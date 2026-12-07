/**
 * Loads font faces for the Branding Studio's font browser on demand: a row's
 * sample when it scrolls into view, a family's regular and bold faces when it
 * is previewed or picked. Bundled faces load through the `@font-face` rules
 * `ensureBundledFontFaces` registers (the browser fetches the file from the
 * build); catalog faces are fetched from jsDelivr (`catalog.ts`) and added as
 * `FontFace`s. Pure apart from the injected backend, so it is unit-tested
 * without a browser.
 *
 * - A queue runs at most `concurrency` faces at once; previews jump it.
 * - A request with an `AbortSignal` that aborts before its face starts leaves
 *   the queue; a face nobody waits for any more aborts its fetch.
 * - A face loads once per page; later requests answer from memory. The
 *   backend may evict catalog faces nobody uses (`onFaceEvicted`); those
 *   load again on the next request.
 * - Each family load that does work is one `studio.font.load` span: family,
 *   source, purpose, bytes, duration and outcome. Nothing about the person or
 *   the workspace is recorded or sent.
 */
import { fireAndForget } from '@core/util/fireAndForget';
import type { Span } from '@macro-inc/observability';
import { err, ok, type Result } from 'neverthrow';

export type FontSourceKind = 'bundled' | 'catalog';

/** Why a family is loaded: a row's sample, a live preview, a pick. */
export type FontLoadPurpose = 'sample' | 'preview' | 'commit';

/** One face of a family: one weight, as a range for variable files. */
export type LoadableFace = {
  /** CSS `font-weight` descriptor (`'400'`, `'100 900'`). */
  weight: string;
  /** The woff2: fetched for catalog faces, used to measure bundled ones. */
  url?: string;
  /** Bytes, when known in advance (library files). */
  bytes?: number;
};

/** A family the loader can load, from either source. */
export type LoadableFont = {
  /** Unique across sources, e.g. `bundled:lora`, `catalog:abel`. */
  key: string;
  cssFamily: string;
  source: FontSourceKind;
  /** The regular face first; the sample needs only that one. */
  faces: readonly LoadableFace[];
};

export type FontLoadError =
  | { kind: 'aborted' }
  | { kind: 'failed'; reason: string };

export type FontLoadInfo = { bytes: number; ms: number; cached: boolean };

/** What the loader needs from the page; `browserFontBackend` is the real one. */
export type FontBackend = {
  /** Loads a face whose `@font-face` rule is registered; resolves its byte size when known. */
  loadRegistered(
    family: string,
    weight: string,
    signal: AbortSignal
  ): Promise<number>;
  /** Fetches a catalog face's file. */
  fetchFile(url: string, signal: AbortSignal): Promise<ArrayBuffer>;
  /**
   * Adds fetched bytes as a face of `family` and waits until it is usable;
   * adds nothing once `signal` aborts.
   */
  addFace(
    family: string,
    data: ArrayBuffer,
    weight: string,
    signal: AbortSignal
  ): Promise<void>;
  /** Marks an added face as used again, so it is evicted last. */
  touchFace?(family: string, weight: string): void;
  /** Tells the loader when the backend dropped an added face to save memory. */
  onFaceEvicted?(listener: (family: string, weight: string) => void): void;
  /** The transferred size of a file the page loaded, when the browser reports it. */
  resourceBytes?(url: string | undefined): number;
  now(): number;
  /** Starts a telemetry span; absent in tests. */
  span?(name: string): Span;
};

export type FontLoader = {
  /** Loads the faces `purpose` needs. Resolves `aborted` as soon as `signal` aborts. */
  load(
    font: LoadableFont,
    purpose: FontLoadPurpose,
    signal?: AbortSignal
  ): Promise<Result<FontLoadInfo, FontLoadError>>;
  /** Whether the faces `purpose` needs are already loaded (no skeleton needed). */
  isLoaded(font: LoadableFont, purpose: FontLoadPurpose): boolean;
};

type FaceTask = {
  id: string;
  run: (signal: AbortSignal) => Promise<number>;
  controller: AbortController;
  waiters: number;
  started: boolean;
  settle: (result: Result<number, FontLoadError>) => void;
  done: Promise<Result<number, FontLoadError>>;
};

const ABORTED: FontLoadError = { kind: 'aborted' };

/** The faces a purpose needs: a sample shows the regular face only. */
export function facesFor(
  font: LoadableFont,
  purpose: FontLoadPurpose
): readonly LoadableFace[] {
  return purpose === 'sample' ? font.faces.slice(0, 1) : font.faces;
}

function faceId(font: LoadableFont, face: LoadableFace): string {
  return `${font.key}|${face.weight}`;
}

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function abortedResult(
  signal?: AbortSignal
): Promise<Result<never, FontLoadError>> {
  return new Promise((resolve) => {
    if (!signal) return;
    if (signal.aborted) {
      resolve(err(ABORTED));
      return;
    }
    signal.addEventListener('abort', () => resolve(err(ABORTED)), {
      once: true,
    });
  });
}

export function createFontLoader(
  backend: FontBackend,
  options: { concurrency?: number } = {}
): FontLoader {
  const concurrency = options.concurrency ?? 4;
  const loaded = new Map<string, number>();
  const tasks = new Map<string, FaceTask>();
  // Added faces by `family|weight`, so an evicted one loads again on request.
  const addedFaces = new Map<string, string>();
  backend.onFaceEvicted?.((family, weight) => {
    const key = `${family}|${weight}`;
    const id = addedFaces.get(key);
    if (id === undefined) return;
    addedFaces.delete(key);
    loaded.delete(id);
  });
  const queue: FaceTask[] = [];
  let running = 0;

  const pump = () => {
    while (running < concurrency && queue.length > 0) {
      const task = queue.shift();
      if (!task) return;
      task.started = true;
      running += 1;
      fireAndForget(runTask(task), 'branding-font-load');
    }
  };

  const finish = (task: FaceTask, result: Result<number, FontLoadError>) => {
    if (tasks.get(task.id) === task) tasks.delete(task.id);
    if (result.isOk()) loaded.set(task.id, result.value);
    task.settle(result);
  };

  const attempt = async (
    task: FaceTask
  ): Promise<Result<number, FontLoadError>> => {
    try {
      return ok(await task.run(task.controller.signal));
    } catch (error) {
      if (task.controller.signal.aborted) return err(ABORTED);
      return err({ kind: 'failed', reason: reasonOf(error) });
    }
  };

  const runTask = async (task: FaceTask): Promise<void> => {
    const result = await attempt(task);
    running -= 1;
    finish(task, result);
    pump();
  };

  const runFace = (
    font: LoadableFont,
    face: LoadableFace
  ): ((signal: AbortSignal) => Promise<number>) => {
    if (font.source === 'bundled') {
      return async (signal) => {
        const bytes = await backend.loadRegistered(
          font.cssFamily,
          face.weight,
          signal
        );
        return face.bytes ?? (backend.resourceBytes?.(face.url) || bytes);
      };
    }
    return async (signal) => {
      if (!face.url) throw new Error('catalog face without a file');
      const data = await backend.fetchFile(face.url, signal);
      if (signal.aborted) throw new Error('aborted');
      await backend.addFace(font.cssFamily, data, face.weight, signal);
      if (signal.aborted) throw new Error('aborted');
      addedFaces.set(`${font.cssFamily}|${face.weight}`, faceId(font, face));
      return data.byteLength;
    };
  };

  /** Joins (or queues) the task for one face; releases it when `signal` aborts. */
  const requestFace = (
    font: LoadableFont,
    face: LoadableFace,
    urgent: boolean,
    signal?: AbortSignal
  ): Promise<Result<number, FontLoadError>> => {
    const id = faceId(font, face);
    const done = loaded.get(id);
    if (done !== undefined) {
      if (font.source === 'catalog') {
        backend.touchFace?.(font.cssFamily, face.weight);
      }
      return Promise.resolve(ok(0));
    }

    let task = tasks.get(id);
    if (!task) {
      let settle: FaceTask['settle'] = () => undefined;
      const promise = new Promise<Result<number, FontLoadError>>((resolve) => {
        settle = resolve;
      });
      const created: FaceTask = {
        id,
        run: runFace(font, face),
        controller: new AbortController(),
        waiters: 0,
        started: false,
        settle,
        done: promise,
      };
      task = created;
      tasks.set(id, created);
      if (urgent) queue.unshift(created);
      else queue.push(created);
    } else if (urgent && !task.started) {
      const index = queue.indexOf(task);
      if (index > 0) {
        queue.splice(index, 1);
        queue.unshift(task);
      }
    }

    const joined = task;
    joined.waiters += 1;
    signal?.addEventListener(
      'abort',
      () => {
        joined.waiters -= 1;
        if (joined.waiters > 0) return;
        if (!joined.started) {
          const index = queue.indexOf(joined);
          if (index >= 0) queue.splice(index, 1);
          finish(joined, err(ABORTED));
          return;
        }
        // A later request for this face starts afresh instead of joining.
        if (tasks.get(joined.id) === joined) tasks.delete(joined.id);
        joined.controller.abort();
      },
      { once: true }
    );
    pump();
    return joined.done;
  };

  const load: FontLoader['load'] = async (font, purpose, signal) => {
    if (signal?.aborted) return err(ABORTED);
    const faces = facesFor(font, purpose);
    if (faces.every((face) => loaded.has(faceId(font, face)))) {
      if (font.source === 'catalog') {
        for (const face of faces) {
          backend.touchFace?.(font.cssFamily, face.weight);
        }
      }
      return ok({ bytes: 0, ms: 0, cached: true });
    }

    const span = backend.span?.('studio.font.load');
    span?.setAttr('font.family', font.cssFamily);
    span?.setAttr('font.source', font.source);
    span?.setAttr('font.purpose', purpose);
    span?.setAttr('font.faces', faces.length);
    const started = backend.now();
    const urgent = purpose !== 'sample';

    // Urgent faces go to the front of the queue one by one: ask for them in
    // reverse, so the regular face ends up first.
    const order = faces.map((_, index) => index);
    if (urgent) order.reverse();
    const requests: Array<Promise<Result<number, FontLoadError>>> = [];
    for (const index of order) {
      const face = faces[index];
      if (face) requests[index] = requestFace(font, face, urgent, signal);
    }
    const all = Promise.all(requests);
    const results = await Promise.race([all, abortedResult(signal)]);
    const ms = Math.round(backend.now() - started);

    const outcome = Array.isArray(results)
      ? results.find((result) => result.isErr())
      : results;
    if (outcome?.isErr()) {
      span?.setAttr('font.outcome', outcome.error.kind);
      if (outcome.error.kind === 'failed') {
        span?.error(new Error(outcome.error.reason));
      }
      span?.setAttr('font.duration_ms', ms);
      span?.end();
      return err(outcome.error);
    }

    const bytes = Array.isArray(results)
      ? results.reduce(
          (sum, result) => sum + (result.isOk() ? result.value : 0),
          0
        )
      : 0;
    span?.setAttr('font.outcome', 'loaded');
    span?.setAttr('font.bytes', bytes);
    span?.setAttr('font.duration_ms', ms);
    span?.end();
    return ok({ bytes, ms, cached: false });
  };

  return {
    load,
    isLoaded: (font, purpose) =>
      facesFor(font, purpose).every((face) => loaded.has(faceId(font, face))),
  };
}

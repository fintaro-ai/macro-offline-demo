/**
 * What the browser does in its own time beside the page's timers: storage,
 * decoding, hashing, fetches the page answers itself. A frame of the film
 * waits for it, or its result would come late by the film's time.
 */

export type ActivityTime = {
  now: () => number;
  /** A task of its own: every promise and message before it has had its turn. */
  hop: () => Promise<void>;
  /** A moment of real time, for work done on other threads. */
  pause: () => Promise<void>;
};

/** This many tasks in a row without news, and the page has nothing left to do. */
const QUIET_HOPS = 3;
/** Work that never ends is not waited for again. */
const LONGEST_WAIT_MS = 8000;

export class Activity {
  private readonly open = new Set<object>();
  private news = 0;

  constructor(private readonly time: ActivityTime) {}

  /** Something changed on the page. */
  touch(): void {
    this.news += 1;
  }

  /** Counts work as open until the returned function is called. */
  begin(): () => void {
    const work = {};
    this.open.add(work);
    this.touch();
    return () => {
      this.open.delete(work);
      this.touch();
    };
  }

  follow<Result>(work: Promise<Result>): Promise<Result> {
    const end = this.begin();
    work.then(end, end);
    return work;
  }

  /** Waits until the page has nothing left to do; false when it took too long. */
  async settle(): Promise<boolean> {
    const since = this.time.now();
    let quiet = 0;
    while (quiet < QUIET_HOPS) {
      const before = this.news;
      await this.time.hop();
      if (this.time.now() - since > LONGEST_WAIT_MS) {
        this.open.clear();
        return false;
      }
      const busy = this.open.size > 0;
      if (busy) await this.time.pause();
      quiet = busy || this.news !== before ? 0 : quiet + 1;
    }
    return true;
  }
}

/** Methods that answer with a promise the browser settles on another thread. */
function promiseMethods(
  host: Window & typeof globalThis
): [object, string[]][] {
  return [
    [host, ['fetch', 'createImageBitmap']],
    [
      host.SubtleCrypto.prototype,
      ['digest', 'importKey', 'sign', 'encrypt', 'decrypt'],
    ],
    [
      host.WebAssembly,
      ['compile', 'compileStreaming', 'instantiate', 'instantiateStreaming'],
    ],
    [
      host.Response.prototype,
      ['arrayBuffer', 'blob', 'formData', 'json', 'text'],
    ],
    [host.Blob.prototype, ['arrayBuffer', 'text']],
    [host.HTMLImageElement.prototype, ['decode']],
    [host.FontFace.prototype, ['load']],
  ];
}

function watchMethod(owner: object, name: string, activity: Activity): void {
  const method: unknown = Reflect.get(owner, name);
  if (typeof method !== 'function') return;
  Reflect.set(owner, name, function (this: unknown, ...values: unknown[]) {
    const answer: unknown = Reflect.apply(method, this, values);
    return answer instanceof Promise ? activity.follow(answer) : answer;
  });
}

function watchStorage(host: Window & typeof globalThis, activity: Activity) {
  const { prototype } = host.IDBDatabase;
  const { transaction } = prototype;
  prototype.transaction = function (...values) {
    const begun = Reflect.apply(transaction, this, values);
    const end = activity.begin();
    for (const ending of ['complete', 'abort']) {
      begun.addEventListener(ending, end, { once: true });
    }
    return begun;
  };

  const factory = host.IDBFactory.prototype;
  const { open } = factory;
  factory.open = function (...values) {
    const request = Reflect.apply(open, this, values);
    const end = activity.begin();
    for (const ending of ['success', 'error', 'blocked']) {
      request.addEventListener(ending, end, { once: true });
    }
    return request;
  };
}

/** Counts what `host` starts, and every change of its document, as news. */
export function watchActivity(
  host: Window & typeof globalThis,
  activity: Activity
): void {
  for (const [owner, names] of promiseMethods(host)) {
    for (const name of names) watchMethod(owner, name, activity);
  }
  watchStorage(host, activity);
  new host.MutationObserver(() => activity.touch()).observe(host.document, {
    attributes: true,
    characterData: true,
    childList: true,
    subtree: true,
  });
}

/**
 * Chrome's built-in model (the Prompt API, `LanguageModel`) as the live
 * agent's chooser. It runs on the visitor's device: the page sends nothing,
 * and Chrome downloads the model itself the first time a click asks for it.
 * Whether it exists depends on the Chrome version, its flags and the device,
 * so every state is reported as it is (`ChromeAiStatus`).
 */

export type ChromeAiStatus =
  /** No `LanguageModel` in this browser. */
  | 'unsupported'
  /** Chrome has it but cannot run it on this device or for these languages. */
  | 'unavailable'
  /** Ready after a download that a click starts. */
  | 'downloadable'
  | 'downloading'
  | 'available';

type Availability =
  | 'unavailable'
  | 'downloadable'
  | 'downloading'
  | 'available';

type LanguageOptions = {
  expectedInputs: { type: 'text'; languages: string[] }[];
  expectedOutputs: { type: 'text'; languages: string[] }[];
};

type ChromeSession = {
  prompt(
    input: string,
    options?: { signal?: AbortSignal; responseConstraint?: object }
  ): Promise<string>;
  destroy(): void;
};

type DownloadMonitor = {
  addEventListener(
    type: 'downloadprogress',
    listener: (event: { loaded: number }) => void
  ): void;
};

/** The part of Chrome's `LanguageModel` the agent uses. */
export type ChromeLanguageModel = {
  availability(options?: LanguageOptions): Promise<Availability>;
  create(
    options?: LanguageOptions & {
      initialPrompts?: { role: 'system'; content: string }[];
      signal?: AbortSignal;
      monitor?: (monitor: DownloadMonitor) => void;
    }
  ): Promise<ChromeSession>;
};

/** Requests come in German or English; the answer is JSON with ids. */
const LANGUAGE_SETS: string[][] = [['de', 'en'], ['en']];

function languageOptions(inputs: string[]): LanguageOptions {
  return {
    expectedInputs: [{ type: 'text', languages: inputs }],
    expectedOutputs: [{ type: 'text', languages: ['en'] }],
  };
}

export function chromeLanguageModel(
  scope: object = globalThis
): ChromeLanguageModel | undefined {
  const api: unknown = Reflect.get(scope, 'LanguageModel');
  if (
    (typeof api === 'object' || typeof api === 'function') &&
    api !== null &&
    typeof Reflect.get(api, 'availability') === 'function' &&
    typeof Reflect.get(api, 'create') === 'function'
  ) {
    // Checked above: the two methods the agent calls exist.
    return api as ChromeLanguageModel;
  }
  return undefined;
}

/** The best state any supported language set reaches, and that set. */
async function bestLanguages(
  api: ChromeLanguageModel
): Promise<{ status: ChromeAiStatus; options?: LanguageOptions }> {
  let fallback: ChromeAiStatus = 'unavailable';
  for (const inputs of LANGUAGE_SETS) {
    const options = languageOptions(inputs);
    let availability: Availability;
    try {
      availability = await api.availability(options);
    } catch {
      continue;
    }
    if (availability === 'unavailable') continue;
    if (availability === 'available') return { status: 'available', options };
    if (fallback === 'unavailable') fallback = availability;
  }
  return { status: fallback };
}

export async function chromeAiStatus(
  api = chromeLanguageModel()
): Promise<ChromeAiStatus> {
  if (!api) return 'unsupported';
  return (await bestLanguages(api)).status;
}

/**
 * Starts Chrome's download of its model (it must follow a click) and waits
 * until it is ready; `onProgress` gets 0..1. Resolves with the final state.
 */
export async function prepareChromeModel(
  onProgress: (loaded: number) => void,
  api = chromeLanguageModel()
): Promise<ChromeAiStatus> {
  if (!api) return 'unsupported';
  for (const inputs of LANGUAGE_SETS) {
    const options = languageOptions(inputs);
    try {
      if ((await api.availability(options)) === 'unavailable') continue;
      const session = await api.create({
        ...options,
        monitor: (monitor) =>
          monitor.addEventListener('downloadprogress', (event) =>
            onProgress(event.loaded)
          ),
      });
      session.destroy();
      return 'available';
    } catch {
      // The next language set, or unavailable below.
    }
  }
  return 'unavailable';
}

/**
 * Asks the on-device model for one answer that fits `schema`; undefined when
 * the model is not ready (a download needs a click first) or fails.
 */
export async function askChrome(options: {
  system: string;
  user: string;
  schema: object;
  signal: AbortSignal;
  api?: ChromeLanguageModel;
}): Promise<string | undefined> {
  const api = options.api ?? chromeLanguageModel();
  if (!api) return undefined;
  const best = await bestLanguages(api);
  if (best.status !== 'available' || !best.options) return undefined;

  let session: ChromeSession | undefined;
  try {
    session = await api.create({
      ...best.options,
      initialPrompts: [{ role: 'system', content: options.system }],
      signal: options.signal,
    });
    return await session.prompt(options.user, {
      signal: options.signal,
      responseConstraint: options.schema,
    });
  } catch {
    return undefined;
  } finally {
    session?.destroy();
  }
}

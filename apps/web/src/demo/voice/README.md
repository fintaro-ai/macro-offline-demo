# Local speech input for the offline demo

Speech to text that runs entirely in the visitor's browser, in German and
English: a microphone button, live partial text while someone speaks and a
final text per utterance. No audio and no text leaves the page. It never
uses the browser's own speech recognition, which in Chrome sends the audio to
a server. The Live-Agent panel (`../agent/ui/agent-panel.tsx`) mounts the
microphone button: the words show in the request field while they are spoken,
and each final text is sent to the agent like a typed request.

Nothing loads until the microphone is turned on: importing this folder costs
a few kilobytes, and the model, its runtime and the workers start with the
first `load()` or `start()`.

## Using it

1. Build the models folder once (168 MB with the fast model, 420 MB with
   both; about 10 s on a fast line):

   ```sh
   cd apps/web
   bun src/demo/voice/scripts/fetch-model.ts <demo package>/models/voice
   bun src/demo/voice/scripts/fetch-model.ts <demo package>/models/voice --model=accurate   # adds Whisper small
   ```

   It downloads the speech model and the voice detector from Hugging Face at
   pinned commits and ONNX Runtime Web from its npm tarball (the version the
   vendored transformers.js was built for), checks every file (SHA-256 for
   LFS files, git blob hash for small ones, the registry's integrity hash for
   the tarball) and writes `manifest.json`, `README.txt` and `NOTICE.txt`.
2. Turn the microphone on. The first time, the button says the model is not
   on this device and offers „Modellordner wählen …“: pick `voice/`, the
   `models/` folder around it, or that folder's parent (File System Access
   API where it exists, `<input webkitdirectory>` elsewhere, file:// included).
   The files are copied into IndexedDB once (progress in %); later visits
   need no folder. A `models/` folder picked for the local AI that has a
   `voice/` folder is used without asking.
3. Speak. Settled words appear in full ink, the newest words lighter until
   the next pass confirms them; each pause ends an utterance and its final
   text arrives.

## API

```ts
import { createVoiceInput } from '@app/demo/voice';   // or a relative path

const voice = createVoiceInput({ language: 'auto', model: 'fast' });
voice.onPartial(({ utterance, stable, unstable, text, language }) => …);
voice.onFinal(({ utterance, text, language, audioMs, latencyMs }) =>
  window.__MACRO_DEMO__.agent.ask(text)
);
await voice.start();   // loads the model if needed, asks for the microphone
await voice.stop();    // closes the microphone; resolves after the last final
voice.dispose();
```

| Member | |
| --- | --- |
| `createVoiceInput({ language?, model? })` | `language`: `'auto'` (German or English, decided per utterance, the default), `'de'`, `'en'`. `model`: `'fast'` (Whisper base, the default) or `'accurate'` (Whisper small). |
| `state()` | `'unsupported' \| 'idle' \| 'loading' \| 'ready' \| 'listening' \| 'error'` |
| `progress()` | While loading: `{ phase: 'files' \| 'model', ratio, loadedBytes, totalBytes, file? }`. |
| `error()` | `{ kind, detail? }` in `error` and `unsupported`: `no-model`, `incomplete-model`, `microphone-denied`, `no-microphone`, `load-failed`, `engine-failed`, `unsupported`. |
| `engine()` | Once ready: `{ model, device: 'webgpu' \| 'wasm', threads, vad: 'silero' \| 'energy', loadMs }`. |
| `load()` | Loads the model without opening the microphone; resolves `true` when ready. |
| `start()` / `stop()` / `cancel()` | Listen; stop and deliver what was said; stop and drop it. |
| `setLanguage(language)` | Takes effect with the next pass, no reload. |
| `onPartial`, `onFinal`, `onState`, `onLevel`, `onPass` | Subscriptions; each returns its unsubscribe. `onLevel` is the microphone level (0..1, 30 times a second) and whether someone is speaking; `onPass` reports every model pass with its duration. |
| `dispose()` | Closes the microphone and the workers. The model stays in IndexedDB. |

A partial with empty `text` takes back the partial of an utterance that
turned out to be noise; such an utterance has no final.

### Solid

```tsx
import { createVoiceInputState, VoiceButton } from '…/demo/voice';

const voice = createVoiceInputState({
  options: () => ({ language: 'auto', model: 'fast' }),
  onFinal: (final) => window.__MACRO_DEMO__.agent.ask(final.text),
});
return <VoiceButton voice={voice} />;          // transcript={false} hides the text
```

`createVoiceInputState` owns the input (disposed with its owner; a changed
`model` makes a new one) and exposes `state`, `progress`, `error`, `engine`,
`partial`, `finals`, `levels` (the last second of level readings), `speaking`,
`start`, `stop`, `toggle`, `cancel`, `load`, `chooseFolder`, `useFolderFiles`
and `clearTranscript`. `VoiceButton` is presentational: the button
(`aria-pressed`, labelled „Spracheingabe starten/beenden“), the waveform, the
loading bar, the error with the folder action, and the transcript
(`aria-live`). Wording: `demo.voice…` in `en/demo.ts` and `de.ts`.

### Spoken narration (optional, off by default)

`createNarration()` speaks a text with `speechSynthesis`, only with voices
whose `localService` is true (Chrome also lists voices that send the text to
a server; those are never used). `setEnabled(true)` turns it on,
`available(language)` says whether the device has such a voice, `speak(text,
language)` resolves `false` when it is off or no local voice exists.

## How it works

```
microphone ─ AudioWorklet ──samples──▶ ears worker ──utterance audio──▶ page ──passes──▶ decoder worker
                  │ level (30/s)        16 kHz, Silero VAD, segmenter     scheduler        Whisper (ONNX Runtime Web)
                  ▼                                                          │
               waveform                                    partial / final ◀─┘
```

- **Capture** (`engine/capture.ts`): `getUserMedia`, an AudioContext at the
  device's rate and a tiny AudioWorklet loaded from a data: URL (a page
  opened from a file may not load a worklet from a blob: URL; browsers that
  refuse data: URLs here get the blob: URL). Samples go
  from the audio thread to the ears worker through a MessagePort, so a busy
  page drops nothing; the page only gets a level reading for the waveform.
- **Ears** (`engine/worker.ts`, role `ears`): converts to 16 kHz
  (`core/resample.ts`, windowed sinc), scores each 32 ms frame with Silero
  VAD (the energy detector in `core/vad.ts` when its file is missing), and
  cuts utterances (`createSegmenter`: 96 ms of speech starts one with 320 ms
  of lead-in, a 576 ms pause ends it, speech past 14 s is cut at its next
  short pause, past 26 s unconditionally).
- **Decoder** (same worker script, role `decoder`): Whisper through the
  vendored transformers.js. The encoder runs on WebGPU when the browser has
  a real GPU adapter and the model's encoder is a float graph, else on
  WebAssembly (four threads when the page is cross-origin isolated, one
  otherwise, which includes every file:// page); the 8-bit decoder always
  runs on WebAssembly. In `auto` one extra decoder step compares the model's
  German and English scores; the audio is encoded once per pass. The GPU has
  to earn its place: while loading, the worker reads a second of silence
  twice (the first pass compiles the shaders), and goes back to WebAssembly
  when that fails or when the second pass takes more than 2.5 s. A pass that
  fails later (a lost device) is read again on WebAssembly, and so is
  everything after it; `engine().device` then says `wasm`.
- **Scheduler** (`core/scheduler.ts`): one pass at a time. A fast engine
  re-reads the growing utterance continuously; a slow one reads when the
  speaker pauses or after a long stretch of new speech. A pass that read all
  of an utterance's speech is its final text without another pass.
- **Stable partials** (`core/stabilize.ts`): a word is stable once two
  consecutive passes agree on it and everything before it; stable words are
  never taken back. Known inventions for silence (subtitle credits,
  bracketed sounds) are removed.
- **Files** (`engine/files.ts`): the picked folder, copied into IndexedDB
  (`macro-demo-files`, bucket `voice`, kept by demo resets) and served under
  `https://demo.invalid/models/voice/…` with `registerFileSource`.

Two workers because a pass cannot be interrupted: listening must not wait
for it. The workers never fetch: a worker does not see the demo's network
layer, so the page hands them every file as a Blob, and the worker replaces
its own `fetch` with a lookup in those Blobs that refuses anything else.
Workers are created with `new Worker(new URL('./engine/worker.ts',
import.meta.url), { type: 'module' })`, which the single-file packager
(`scripts/offline-html/pack.cjs`) bundles and serves from a blob: URL.

A page opened from a file (file://, the single-file build included) has an
opaque origin, and Chromium starts no module worker from a blob: URL there.
On such a page `spawnVoiceWorker` starts a classic worker from a few lines of
bootstrap instead, sends it the real worker's code as a Blob, and the
bootstrap imports it from a URL it makes itself. Either way the worker posts
`booted` once its script ran, and the page sends `init` only after that. On
one thread the ONNX runtime uses the loader built into the vendored bundle
and the `.wasm` it is handed, so nothing is imported at run time; only the
threaded runtime (cross-origin isolated pages) loads its loader module from a
blob: URL.

## Models and measurements

Measured in headless Chromium 147 on a shared 4-core x86 VM (other jobs were
running, so times are upper bounds), WebAssembly only, on 10 German clips
(Multilingual LibriSpeech test, 5 speakers, 165 s, literary 19th-century
prose) and 10 English clips (LibriSpeech dev-clean, 5 speakers, 56 s). "Pass"
is the time to read a 3 s clip, which is close to the fixed cost of any pass
(Whisper always encodes a 30 s window). Rows marked * ran on a subset of 4 + 4
clips, on which Whisper base scores 11.1 % / 2.5 %.

| Model (encoder / decoder) | Size | WER de | WER en | Pass, 1 thread | Pass, 4 threads |
| --- | --- | --- | --- | --- | --- |
| Whisper tiny (float / 8-bit) | 64 MB | 28.1 % | 2.0 % | 1.8 s | |
| Whisper tiny (8-bit / 8-bit) | 41 MB | 153.8 % | 7.4 % | 1.5 s | |
| **Whisper base (float / 8-bit), `fast`** | 139 MB | 16.7 % | 2.0 % | 3.9 s | 1.4 s |
| Whisper base (8-bit / 8-bit) | 77 MB | 22.8 % | 2.7 % | 3.2 s | |
| Whisper base (4-bit / 8-bit) * | 73 MB | 15.1 % | 2.5 % | 4.5 s | |
| **Whisper small (8-bit / 8-bit), `accurate`** * | 252 MB | 5.6 % | 2.5 % | 9.9 s | 4.1 s |
| Whisper small (4-bit / 8-bit) * | 223 MB | 7.1 % | 2.5 % | 14.9 s | 8.8 s |
| Whisper small (float / 8-bit), 1 + 1 clips | 510 MB | | | | 4.6 s |

What decided it:

- **transformers.js + ONNX Runtime Web, not whisper.cpp.** The prebuilt
  whisper.cpp WebAssembly packages on npm are built with pthreads and need
  `SharedArrayBuffer`, which a page only has when it is cross-origin
  isolated. A file:// page never is, and the demo's servers do not send the
  headers. ONNX Runtime Web runs on one thread without it, and its WebGPU
  backend is the only route to a pass well under a second.
- **A float encoder.** The 8-bit encoder costs Whisper base six points of
  German word error and makes Whisper tiny unusable; the 8-bit decoder costs
  nothing measurable and is fastest on the CPU.
- **`fast` is Whisper base.** Tiny is twice as fast but gets every fourth
  German word wrong. English is at 2 % with either.
- **`accurate` is Whisper small**, which halves the German errors again. On
  one WebAssembly thread a pass takes about 10 s, slower than speaking: use
  it where finals may take a moment. Its encoder is 8-bit (it loses little
  at this size and keeps the download at 252 MB), so it always runs on
  WebAssembly; the float encoder (353 MB more) is what WebGPU would need, and
  loading it crashed the tab once here under memory pressure.
- transformers.js has no language detection (without a language it reads
  German as English: 98 % word error), hence the worker's own German/English
  check.

Runtime files: `ort-wasm-simd-threaded.asyncify.{mjs,wasm}`, 26.9 MB (the
build that also drives WebGPU; on the CPU it was as fast as the plain one).
Silero VAD: 2.2 MB.

## Files

| Path | |
| --- | --- |
| `index.ts` | The public exports. |
| `voice-input.ts` | `createVoiceInput`: state, loading, the two workers, the microphone. |
| `create-voice-input.ts`, `voice-button.tsx` | The Solid primitive and the microphone button. |
| `narration.ts` | Local-voice narration. |
| `core/` | Pure logic with unit tests: `catalog.ts` (models, folder layout, manifest; shared with the scripts), `resample.ts`, `vad.ts`, `utterance.ts`, `stabilize.ts`, `scheduler.ts`, `serial.ts`, `types.ts`. |
| `engine/` | Browser parts: `capture.ts`, `worker.ts`, `protocol.ts`, `files.ts`. |
| `vendor/transformers/` | `@huggingface/transformers` 4.3.2 (Apache-2.0, with onnxruntime-web's JavaScript, MIT) from the npm tarball, `VENDOR.json` (integrity, sha256, patches), typed subset `transformers.d.mts`. Rebuild with `bun src/demo/voice/scripts/vendor-transformers.ts`. |
| `scripts/fetch-model.ts` | Builds the models folder. |
| `fixture/` | A page with only the speech input: `/src/demo/voice/fixture/index.html` on a demo dev server (`?ui=de\|en&language=auto\|de\|en&model=fast\|accurate&device=auto\|wasm\|webgpu`). |
| `e2e/` | `voice-e2e.ts` (Chromium with a recording as the microphone, the fixture on a dev server), `voice-file-e2e.ts` with its page `file-page.ts` (the same from one HTML file opened from file://), `fetch-test-audio.ts` (CC BY 4.0 test clips), `audio.ts`. |

## Checks

```sh
cd apps/web
bunx vitest run --project demo src/demo/voice
bun src/demo/voice/e2e/fetch-test-audio.ts /tmp/voice-clips
bun src/demo/voice/e2e/voice-e2e.ts http://localhost:3005/src/demo/voice/fixture/index.html \
  --models=<demo package>/models/voice --clips=/tmp/voice-clips [--json=report.json]
bun src/demo/voice/e2e/voice-file-e2e.ts \
  --models=<demo package>/models/voice --clips=/tmp/voice-clips [--json=report.json]
```

The end-to-end test plays two German and two English utterances into
Chromium's fake microphone and fails unless each comes back in its language
within the word error limit, partial text streamed, the model reloads from
IndexedDB without the folder, no request left the page and the page reported
no error.

`voice-file-e2e.ts` needs no server and no build of the demo: it bundles the
speech input alone (`e2e/file-page.ts`) and the worker with esbuild, packs
them with `scripts/offline-html/pack.cjs` into one HTML file with the demo's
content security policy, opens it from file:// and plays one German and one
English utterance. Same conditions, except that it does not look for partial
text. Both tests start a Chromium that needs about 1 GB of memory.

## Gotchas

- **The WebGPU path is neither timed nor proven.** No machine with a GPU ran
  this. Headless Chromium only has a software adapter (`isFallbackAdapter`,
  with `--enable-unsafe-webgpu`), which `auto` never uses. Forced onto it
  (`?device=webgpu`), the model loaded once, in 239 s, and no pass finished
  in the minute after; later attempts ran out of memory on the shared test
  machine. So the first run on a real GPU is the first real test of that
  path. What bounds the risk: `auto` takes the GPU only on a real adapter,
  keeps it only when a warmed-up pass is fast, and returns to WebAssembly
  when a pass fails (see Decoder above). It cannot notice a GPU that returns
  wrong text.
- **One thread on file://.** Threads need cross-origin isolation
  (`Cross-Origin-Opener-Policy: same-origin` and
  `Cross-Origin-Embedder-Policy: require-corp`); a host that sends both gets
  four threads and passes about 2.8 times faster.
- **Encode-once uses library internals** (`forward_params`,
  `_prepare_encoder_decoder_kwargs_for_generation`) of the pinned
  transformers.js. If a pass fails with it, the worker turns it off and
  encodes twice in `auto`.
- **Microphone permission is not remembered for file:// pages**; the browser
  asks on every start.
- The vendored bundle is patched in two places by the vendoring script: the
  public CDN address it carries as the runtime's default points at
  `demo.invalid` (the worker sets the runtime before any session starts), and
  the ONNX runtime's special case for scripts loaded from file: URLs is off.
  In the single-file build every module's `import.meta.url` is a `file:`
  address while the page's origin is opaque; that case then builds a URL on
  the origin "null" and throws while the module loads.

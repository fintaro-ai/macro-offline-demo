# Local AI (WebGPU) for the offline demo

The demo's AI answers with prepared texts by default (the AI domain,
`handlers/ai-agents-routines-search`). This folder adds an optional local
model: WebLLM runs Qwen2.5-Instruct on the visitor's GPU in the browser and
answers free-form prompts, grounded in the demo store (documents, emails,
tasks, CRM, …). Nothing leaves the page: the model files come from a folder
the visitor picks, or from a folder of the site that hosts the demo, and are
served in-page under `https://demo.invalid/models/…`.

## Using it

1. Build the folder once (about 0.89 GB, 50 s on a fast line):

   ```sh
   cd apps/web
   bun src/demo/ai/scripts/fetch-model.ts <demo package>/models
   # GPUs without shader-f16 need the q4f32 variant too (another 0.89 GB):
   bun src/demo/ai/scripts/fetch-model.ts <demo package>/models --variants=f16,f32
   # Small model for weak machines and tests (0.3 GB):
   bun src/demo/ai/scripts/fetch-model.ts <dir> --model=Qwen2.5-0.5B-Instruct-q4f32_1-MLC
   ```

   It downloads the MLC weights from Hugging Face at a pinned commit and the
   WebLLM model library (wasm) that matches the vendored WebLLM, checks every
   file (SHA-256 for LFS files, git blob hash for small ones), and writes
   `manifest.json`, `README.txt` and `NOTICE.txt` (Apache-2.0 notices).
2. In the demo: Demo controls → „Lokale KI (WebGPU)“ → „Modellordner
   wählen …“ (File System Access API, remembered) or „Ordner hochladen …“
   (`<input webkitdirectory>`, every browser, file:// included), then the
   switch. Loading copies the model into IndexedDB once (progress in %); later
   visits load from there without the folder.
3. Free-form prompts in any AI chat (Home composer, Agents, document chat)
   now get a local answer: retrieval over the workspace, the model's text
   streamed token by token with `[n]` citations turned into chips, a sources
   line and a "generated locally" footer. Prompts with a prepared answer
   (day overview, inbox summary, draft an email, …) keep it; a session whose
   model is `local/…` (listed in the model picker as „Qwen 2.5 1.5B · lokal
   (WebGPU)“ while the model is ready) always asks the local model.

States the section shows: checking → not supported (with the reason: no
WebGPU, no adapter, limits, insecure context) / no model / not loaded /
loading n % / ready / error. While the switch is on and the model is not
ready, it says „Fallback: vorbereitete Antworten aktiv“: prepared answers
answer. A load error, a lost GPU device, a model silent for 25 s before its
first word, or empty output hands the turn to the prepared answer.

## A model folder on the site

A hosted demo can carry the folder itself. The page names it in
`<meta name="macro-demo-models" content="./models/">` (written at build time
by `VITE_DEMO_MODELS_URL`, or afterwards by `scripts/demo-pages/pack.mjs
--models=<dir>`), resolved against the page; only a folder of the page's own
http(s) origin counts. The section then says the model is hosted on this site
and „Modell laden“ fetches it (one `manifest.json` request per visit, the
files when the model loads). A folder the visitor picks wins over it, and
„Entfernen“ leaves it in place. GitHub Pages fits the 0.5B models only: the
1.5B model's first shard is 117 MB (docs/demo/HOSTING.md).

## Files

| Path | |
| --- | --- |
| `local-model.ts` | State and actions (detect, pick folder, load, unload, remove), the `macro-demo:local-ai` setting, `window.__MACRO_DEMO_LOCAL_AI__`. |
| `local/catalog.ts` | Models (repo, pinned revision, model lib, VRAM, sizes), folder layout, manifest type. Shared with the scripts. |
| `local/gpu.ts` | WebGPU detection with WebLLM's limits; retries a null adapter while the GPU process starts. |
| `local/folder.ts` | Picks/restores the folder, or reads the one the site hosts (`openHostedModels`), validates it against the manifest, serves it with `registerFileSource('models', …)`; maps `<id>/resolve/main/<file>` to `<id>/<file>`. |
| `local/engine.ts` | Loads WebLLM lazily (6.8 MB chunk), main-thread `MLCEngine`, IndexedDB cache, streaming generation, interrupt. |
| `local/rag.ts` | Keywords, retrieval merge, the grounded prompt (4096-token budget), citation stream, sources line. |
| `local/provider.ts` | The AI provider registered with the AI domain (`registerAiProvider`, priority 10). |
| `local/messages.ts` | German and English wording. |
| `ui/local-ai-section.tsx`, `ui/panel.tsx` | The section and its registration in the demo controls (`ui/extensions.ts`). |
| `vendor/web-llm/` | `@mlc-ai/web-llm` 0.2.89 (Apache-2.0) from the npm tarball, `VENDOR.json` (integrity, sha256, patches), typed subset `web-llm.d.mts`. Rebuild with `bun src/demo/ai/scripts/vendor-web-llm.ts`. |
| `../handlers/local-ai-webgpu/index.ts` | Registers provider, panel section and the model catalog entry; starts detection. |

## Decisions and gotchas

- **Main thread, IndexedDB cache.** Workers do not see the demo's network
  patches, and WebLLM's default Cache API backend fetches past
  `window.fetch`; `cacheBackend: 'indexeddb'` uses the global `fetch`, which
  the demo answers from the folder.
- **Vendored patch.** WebLLM names its databases `webllm/{config,model,wasm}`.
  Demo resets, starts and language switches delete every database whose name
  does not start with `macro-demo`, so the vendoring script renames them to
  `macro-demo-webllm/…`; a loaded model survives a reset.
- **The library is a lazy chunk.** Nothing of WebLLM loads unless the
  visitor turns the model on or a model was cached before. A single-file
  file:// package inlines it like every other lazy chunk (6.8 MB); keep it
  in mind for parse time.
- **f16.** `chooseLocalModel` picks q4f16 when the adapter has
  `shader-f16`, else q4f32; a folder with only the f16 variant on such a GPU
  reports "needs f16".
- **Verification without a GPU.** Headless Chromium has no GPU adapter (the
  section says "not supported", the fallback path). With
  `--enable-unsafe-webgpu` it exposes SwiftShader (CPU WebGPU, no
  `shader-f16`): the whole pipeline runs, slowly, with the 0.5B q4f32 model.
  Unit tests: `bunx vitest run --project demo src/demo/ai`. End to end:
  `bun tests/demo-e2e/local-ai-webgpu.spec.ts http://localhost:3005/app/ [--models=<dir>]`.

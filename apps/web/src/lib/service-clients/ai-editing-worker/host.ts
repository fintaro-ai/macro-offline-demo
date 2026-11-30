import { developmentProxyUrl } from '../../core/constant/developmentProxy';

// Full-URL override (scheme included) for pointing at a local wrangler dev
// worker, e.g. VITE_AI_EDITING_WORKER_URL=http://localhost:8788 bun run dev
const overrideUrl: string | undefined = import.meta.env
  .VITE_AI_EDITING_WORKER_URL;

/** The host the browser sends AI editing requests to; also in the connect CSP. */
export const AI_EDITING_WORKER_HOST =
  overrideUrl?.replace(/\/$/, '') ??
  developmentProxyUrl(
    import.meta.env.MODE === 'development'
      ? 'https://ai-editing-worker-dev.macroverse.workers.dev'
      : 'https://ai-editing-worker.macroverse.workers.dev'
  );

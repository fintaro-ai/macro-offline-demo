/**
 * `@livekit/krisp-noise-filter` in demo builds (vite.base.ts aliases it
 * here). The real filter loads an AudioWorklet module and its model at
 * runtime; the demo answers "unsupported", so calls fall back to the
 * browser's own noise suppression (`CallContext.tsx`).
 */

type NoiseFilterOptions = { quality?: 'low' | 'medium' | 'high' };

export const isKrispNoiseFilterSupported = (): boolean => false;

/** Never called while `isKrispNoiseFilterSupported()` is false; inert. */
export const KrispNoiseFilter = (options?: NoiseFilterOptions) => ({
  name: 'demo-noise-filter',
  options,
  init: async () => undefined,
  restart: async () => undefined,
  destroy: async () => undefined,
  setEnabled: async (_enabled: boolean) => undefined,
  isEnabled: () => false,
  processedTrack: undefined as MediaStreamTrack | undefined,
});

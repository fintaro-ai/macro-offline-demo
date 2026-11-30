/**
 * `@livekit/track-processors` in demo builds (vite.base.ts aliases it here).
 * Background blur needs MediaPipe's WASM and a segmentation model from
 * jsDelivr and storage.googleapis.com; the demo loads nothing from the
 * network, so it reports background effects as unsupported. The app then
 * keeps the plain camera ("a truthful neutral tile, not simulated blur").
 */

type ProcessorOptions = Record<string, unknown>;

class DemoProcessorWrapper {
  static readonly isSupported = false;
  static hasModernApiSupport = false;
  static hasFallbackApiSupport = false;
  name = 'demo-background-processor';
  processedTrack: MediaStreamTrack | undefined = undefined;

  constructor(readonly options: ProcessorOptions = {}) {}

  async init(options: { track: MediaStreamTrack }): Promise<void> {
    // Unsupported: hand back the camera unchanged if anyone asks.
    this.processedTrack = options.track;
  }

  async restart(options: { track: MediaStreamTrack }): Promise<void> {
    this.processedTrack = options.track;
  }

  async updateTransformerOptions(_options: ProcessorOptions): Promise<void> {}

  async switchTo(_options: ProcessorOptions): Promise<void> {}

  async destroy(): Promise<void> {
    this.processedTrack = undefined;
  }
}

export const ProcessorWrapper = DemoProcessorWrapper;
export type BackgroundProcessorWrapper = DemoProcessorWrapper;

export const supportsBackgroundProcessors = (): boolean => false;
export const supportsModernBackgroundProcessors = (): boolean => false;

export const BackgroundProcessor = (
  options: ProcessorOptions = {},
  name?: string
): DemoProcessorWrapper => {
  const processor = new DemoProcessorWrapper(options);
  if (name) processor.name = name;
  return processor;
};

export const BackgroundBlur = (): DemoProcessorWrapper =>
  new DemoProcessorWrapper({ mode: 'background-blur' });

export const VirtualBackground = (): DemoProcessorWrapper =>
  new DemoProcessorWrapper({ mode: 'virtual-background' });

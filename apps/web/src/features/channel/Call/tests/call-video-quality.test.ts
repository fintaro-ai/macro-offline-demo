import { beforeAll, describe, expect, it } from 'vitest';
import { screenSharePublishOptions } from '../call-video-quality';
import { loadLivekit } from '../livekit-loader';

function layerHeights(
  quality: Parameters<typeof screenSharePublishOptions>[0],
  short: number
) {
  return screenSharePublishOptions(
    quality,
    short
  ).screenShareSimulcastLayers?.map((layer) => layer.height);
}

describe('screenSharePublishOptions', () => {
  beforeAll(async () => {
    await loadLivekit();
  });

  it('sends Full HD at 60 fps with two lower layers on a 1080p display', () => {
    const options = screenSharePublishOptions('1080p60', 1080);
    expect(options.screenShareEncoding).toEqual({
      maxBitrate: 8_000_000,
      maxFramerate: 60,
    });
    expect(layerHeights('1080p60', 1080)).toEqual([540, 720]);
  });

  it('keeps 720p and 1080p layers under a 4K share of a 4K display', () => {
    expect(layerHeights('2160p30', 2160)).toEqual([720, 1080]);
  });

  it('drops layers the display cannot exceed', () => {
    expect(layerHeights('2160p30', 1080)).toEqual([720]);
    expect(layerHeights('1440p60', 1080)).toEqual([720]);
  });

  it('falls back to default layers when none fit', () => {
    expect(
      screenSharePublishOptions('1080p60', 480).screenShareSimulcastLayers
    ).toBeUndefined();
  });
});

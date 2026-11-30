import type { Room } from 'livekit-client';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  applyShareMode,
  screenSharePublishOptions,
  shareFrameRate,
} from '../call-video-quality';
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

describe('share mode', () => {
  it('keeps the tier frame rate for motion and caps text at 15 fps', () => {
    expect(shareFrameRate('1080p60', 'motion')).toBe(60);
    expect(shareFrameRate('1080p60', 'text')).toBe(15);
    expect(shareFrameRate('2160p30', 'text')).toBe(15);
  });

  it('switches a running share without a new capture', async () => {
    const track = {
      contentHint: '',
      getConstraints: () => ({ width: 2560, height: 1440, frameRate: 60 }),
      applyConstraints: vi.fn(async () => {}),
    };
    const room = {
      localParticipant: {
        getTrackPublication: vi.fn(() => ({
          track: { mediaStreamTrack: track },
        })),
      },
    } as unknown as Room;

    await applyShareMode(room, '1440p60', 'text');
    expect(track.contentHint).toBe('text');
    expect(track.applyConstraints).toHaveBeenLastCalledWith({
      width: 2560,
      height: 1440,
      frameRate: 15,
    });

    await applyShareMode(room, '1440p60', 'motion');
    expect(track.contentHint).toBe('motion');
    expect(track.applyConstraints).toHaveBeenLastCalledWith({
      width: 2560,
      height: 1440,
      frameRate: 60,
    });
  });
});

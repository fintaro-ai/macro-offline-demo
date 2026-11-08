import type {
  Room,
  ScreenShareCaptureOptions,
  TrackPublishOptions,
  VideoCaptureOptions,
  VideoEncoding,
  VideoQuality,
} from 'livekit-client';
import { getLivekit } from './livekit-loader';

/**
 * Video quality for calls. Everything sends Full HD by default: cameras at
 * 1080p30, screen shares at 1080p60. Higher screen-share tiers are opt-in.
 *
 * Every tier publishes simulcast layers, so LiveKit forwards each viewer the
 * best layer their connection holds. A 4K share therefore still reaches a
 * viewer on a weak line, as 1080p or 720p.
 */

type Layer = { width: number; height: number; fps: number; bitrate: number };

type ShareTier = {
  top: Layer;
  /** Lower simulcast layers, smallest first. LiveKit sends at most two. */
  layers: [Layer, Layer];
};

export const SHARE_QUALITIES = {
  '1080p60': {
    top: { width: 1920, height: 1080, fps: 60, bitrate: 8_000_000 },
    layers: [
      { width: 960, height: 540, fps: 30, bitrate: 1_000_000 },
      { width: 1280, height: 720, fps: 30, bitrate: 2_500_000 },
    ],
  },
  '1440p60': {
    top: { width: 2560, height: 1440, fps: 60, bitrate: 14_000_000 },
    layers: [
      { width: 1280, height: 720, fps: 30, bitrate: 2_500_000 },
      { width: 1920, height: 1080, fps: 30, bitrate: 5_000_000 },
    ],
  },
  '2160p30': {
    top: { width: 3840, height: 2160, fps: 30, bitrate: 20_000_000 },
    layers: [
      { width: 1280, height: 720, fps: 30, bitrate: 2_500_000 },
      { width: 1920, height: 1080, fps: 30, bitrate: 5_000_000 },
    ],
  },
} satisfies Record<string, ShareTier>;

export type ShareQuality = keyof typeof SHARE_QUALITIES;

export function isShareQuality(value: unknown): value is ShareQuality {
  return typeof value === 'string' && value in SHARE_QUALITIES;
}

// Mirrors VideoQuality so this module needs no livekit-client value import.
const LK_VIDEO_QUALITY = {
  LOW: 0 as VideoQuality.LOW,
  MEDIUM: 1 as VideoQuality.MEDIUM,
  HIGH: 2 as VideoQuality.HIGH,
} as const;

export const VIEW_QUALITIES = {
  auto: {
    quality: LK_VIDEO_QUALITY.HIGH,
  },
  medium: {
    quality: LK_VIDEO_QUALITY.MEDIUM,
  },
  low: {
    quality: LK_VIDEO_QUALITY.LOW,
  },
} as const;

export type ViewQuality = keyof typeof VIEW_QUALITIES;

export function isViewQuality(value: unknown): value is ViewQuality {
  return typeof value === 'string' && value in VIEW_QUALITIES;
}

/** Camera capture: Full HD where the camera offers it (ideal, not exact). */
export const CAMERA_CAPTURE: VideoCaptureOptions = {
  resolution: { width: 1920, height: 1080, frameRate: 30 },
};

export const CAMERA_ENCODING: VideoEncoding = {
  maxBitrate: 3_000_000,
  maxFramerate: 30,
};

/**
 * Capture constraints for a screen share at the given tier. Safari gets none:
 * it applies them as maximums and Safari 17 mis-handles them, so livekit leaves
 * its capture unconstrained too.
 */
export function screenShareResolution(
  quality: ShareQuality
): ScreenShareCaptureOptions['resolution'] {
  if (getLivekit()?.getBrowser()?.name === 'Safari') return undefined;
  const { top } = SHARE_QUALITIES[quality];
  return { width: top.width, height: top.height, frameRate: top.fps };
}

/**
 * Publish options for a screen share at the given tier. Layers at least as
 * tall as the display are dropped: the encoder never upscales, so they would
 * repeat the full-size picture at a second bitrate.
 */
export function screenSharePublishOptions(
  quality: ShareQuality,
  displayShortSide: number
): TrackPublishOptions {
  const tier = SHARE_QUALITIES[quality];
  const encoding = {
    screenShareEncoding: {
      maxBitrate: tier.top.bitrate,
      maxFramerate: tier.top.fps,
    },
  };
  const livekit = getLivekit();
  const layers = tier.layers.filter(
    (l) => Math.min(l.width, l.height) < displayShortSide
  );
  if (!livekit || layers.length === 0) return encoding;
  return {
    ...encoding,
    screenShareSimulcastLayers: layers.map(
      (l) => new livekit.VideoPreset(l.width, l.height, l.bitrate, l.fps)
    ),
  };
}

/** Requests the viewer's chosen layer for every remote video track. */
export function applyViewQuality(room: Room, quality: ViewQuality) {
  const target = VIEW_QUALITIES[quality].quality;
  for (const participant of room.remoteParticipants.values()) {
    for (const publication of participant.videoTrackPublications.values()) {
      publication.setVideoQuality(target);
    }
  }
}

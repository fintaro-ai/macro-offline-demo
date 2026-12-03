/**
 * The simulator's device frames: sizes and the address each frame loads.
 * A frame loads this same page (same origin, so it shares the saved demo
 * world and the brand) with the device and simulator parameters and the
 * public booking route as its hash. Boot parameters of the page around it
 * (reset, start, language) are never carried into a frame.
 */
import { DEMO_CLEAN_PARAM } from '../../ui/visibility';
import { FRAME_PARAM } from '../../mode';
import { SIMULATOR_FRAME_PARAM } from '../bridge';
import { FRAME_SCHEME_PARAM, FRAME_TIME_ZONE_PARAM } from '../frame-env';

export type SimulatorDeviceId = 'phone' | 'tablet' | 'desktop';

export type SimulatorDevice = {
  id: SimulatorDeviceId;
  width: number;
  height: number;
  scale: number;
};

export const SIMULATOR_DEVICES: readonly SimulatorDevice[] = [
  { id: 'phone', width: 390, height: 844, scale: 0.62 },
  { id: 'tablet', width: 820, height: 1180, scale: 0.44 },
  { id: 'desktop', width: 1280, height: 860, scale: 0.5 },
];

export type FrameScheme = 'light' | 'dark';

export type FrameOptions = {
  scheme: FrameScheme;
  timeZone: string;
};

export function simulatorFrameUrl(
  device: SimulatorDeviceId,
  path: string,
  options: FrameOptions
): string {
  const url = new URL(location.origin + location.pathname);
  url.searchParams.set(FRAME_PARAM, device);
  url.searchParams.set(SIMULATOR_FRAME_PARAM, '1');
  url.searchParams.set(DEMO_CLEAN_PARAM, '1');
  url.searchParams.set(FRAME_SCHEME_PARAM, options.scheme);
  url.searchParams.set(FRAME_TIME_ZONE_PARAM, options.timeZone);
  return `${url.href}#${path}`;
}

/** Guest zones the simulator offers: the DACH region and two far away. */
export const SIMULATOR_TIME_ZONES: readonly string[] = [
  'Europe/Vienna',
  'Europe/Berlin',
  'Europe/Zurich',
  'Europe/London',
  'America/New_York',
  'Asia/Tokyo',
];

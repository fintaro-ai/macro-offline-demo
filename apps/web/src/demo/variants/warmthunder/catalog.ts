/**
 * What Warmthunder offers: its native tabs, the look it gives Macro's
 * modules, wallpapers, motions, accents and default settings. Plain data, no
 * UI.
 *
 * Two kinds of tab show the two ways to use Macro:
 * - `live`: a Macro module (by its nav id: `mail`, `tasks`, …) in the one
 *   same-origin frame of the real app; which modules there are, and their
 *   names and icons, come from the app (`tabs.ts`);
 * - `native`: a view of the kit's own over Macro's endpoints
 *   (`../kit/data/macro-backend.ts`: Macro as the backend).
 */
import type { TranslationKey } from '@app/lib/i18n';
import { NATIVE_VIEWS, type VariantNativeView } from '../frame-messages';
import type { IconName } from './icons';

export type WtTabKind = 'live' | 'native';
export type WtNativeView = 'board' | 'notes' | 'agenda' | 'config';

export type WtNativeTab = {
  id: WtNativeView;
  color: string;
  icon: IconName;
  nameKey: TranslationKey;
  moodKey: TranslationKey;
};

export const NATIVE_TABS: readonly WtNativeTab[] = [
  {
    id: 'board',
    color: '#93C7BC',
    icon: 'check',
    nameKey: 'demoVariants.wtWindowBoard',
    moodKey: 'demoVariants.wtMoodBoard',
  },
  {
    id: 'notes',
    color: '#B7D6DC',
    icon: 'note',
    nameKey: 'demoVariants.wtWindowNotes',
    moodKey: 'demoVariants.wtMoodNotes',
  },
  {
    id: 'agenda',
    color: '#627695',
    icon: 'agenda',
    nameKey: 'demoVariants.wtWindowAgenda',
    moodKey: 'demoVariants.wtMoodAgenda',
  },
  {
    id: 'config',
    color: '#C9B7A0',
    icon: 'sliders',
    nameKey: 'demoVariants.wtWindowConfig',
    moodKey: 'demoVariants.wtMoodConfig',
  },
];

/**
 * Tabs a fresh Warmthunder starts without: Drive's Forms and Spreadsheets
 * entries, which the configurator switches on. Canvas and Database start on.
 */
export const DEFAULT_HIDDEN_TABS: readonly string[] = [
  'drive-forms',
  'drive-spreadsheets',
];

export function nativeTab(id: string): WtNativeTab | undefined {
  return NATIVE_TABS.find((tab) => tab.id === id);
}

/**
 * The native view a tab opens as a window of the floating frame, or none:
 * the configurator is a tab only, it edits the rail the windows do not have.
 */
export function windowView(id: string): VariantNativeView | undefined {
  return NATIVE_VIEWS.find((view) => view === id);
}

/** Whether a tab is a Macro module in the live frame (not a native view). */
export function isLive(id: string): boolean {
  return nativeTab(id) === undefined;
}

/** Warmthunder's colour, and a mood line, for a Macro module. */
export type WtLiveStyle = { color: string; moodKey?: TranslationKey };

const DRIVE_STYLE: WtLiveStyle = {
  color: '#A7C4B2',
  moodKey: 'demoVariants.wtMoodDocuments',
};

export const LIVE_STYLE: Readonly<Record<string, WtLiveStyle>> = {
  home: { color: '#C8B9A6', moodKey: 'demoVariants.wtMoodHome' },
  notifications: { color: '#A9BCD0' },
  mail: { color: '#91B5CA', moodKey: 'demoVariants.wtMoodMail' },
  channels: { color: '#B5ACCE', moodKey: 'demoVariants.wtMoodChannels' },
  calls: { color: '#9EC1B8' },
  external: { color: '#B9C59A' },
  calendar: { color: '#D4A295', moodKey: 'demoVariants.wtMoodCalendar' },
  'booking-links': {
    color: '#C7A2B4',
    moodKey: 'demoVariants.wtMoodScheduling',
  },
  tasks: { color: '#D7BC82', moodKey: 'demoVariants.wtMoodTasks' },
  documents: DRIVE_STYLE,
  'drive-databases': {
    color: '#9DB9C9',
    moodKey: 'demoVariants.wtMoodDatabases',
  },
  'drive-forms': DRIVE_STYLE,
  'drive-canvases': {
    color: '#C6B3CF',
    moodKey: 'demoVariants.wtMoodCanvases',
  },
  'drive-spreadsheets': DRIVE_STYLE,
  agents: { color: '#B3A6CF' },
  companies: { color: '#9FB7A0', moodKey: 'demoVariants.wtMoodCustomers' },
  contracts: { color: '#B8A58C', moodKey: 'demoVariants.wtMoodContracts' },
};

/** The look of a module Warmthunder has no colour of its own for. */
export const NEUTRAL_LIVE_STYLE: WtLiveStyle = { color: '#A9B4BC' };

export function liveStyle(id: string): WtLiveStyle {
  return LIVE_STYLE[id] ?? NEUTRAL_LIVE_STYLE;
}

export type WtWallpaper = {
  nameKey: TranslationKey;
  /** Sky, haze, ridges, water, shore and light, in landscape order. */
  colors: readonly [string, string, string, string, string, string, string];
  orb: string;
};

export const WALLPAPERS = {
  alpine: {
    nameKey: 'demoVariants.wtWallAlpine',
    colors: [
      '#DEE5EE',
      '#ADC5DB',
      '#779BAE',
      '#527C94',
      '#224E53',
      '#729DAE',
      '#C4D7E0',
    ],
    orb: 'linear-gradient(150deg,#e6e8ee 6%,#93b1c5 43%,#224e53 80%)',
  },
  coast: {
    nameKey: 'demoVariants.wtWallCoast',
    colors: [
      '#E3EAE7',
      '#C1DCDD',
      '#89BEC7',
      '#70A7B5',
      '#2F717E',
      '#72B3C2',
      '#D9ECEC',
    ],
    orb: 'linear-gradient(150deg,#f1eee4,#86bdc5 50%,#286b7b)',
  },
  dune: {
    nameKey: 'demoVariants.wtWallDune',
    colors: [
      '#EFE3D4',
      '#DDC6B0',
      '#C2AB96',
      '#AE8D75',
      '#6D6652',
      '#A29879',
      '#E8D5BC',
    ],
    orb: 'linear-gradient(150deg,#efdfc8,#c6a88b 50%,#746952)',
  },
  aurora: {
    nameKey: 'demoVariants.wtWallAurora',
    colors: [
      '#B6CCCF',
      '#8FBABF',
      '#758CAA',
      '#59768A',
      '#244E59',
      '#568E99',
      '#D0E3D4',
    ],
    orb: 'linear-gradient(150deg,#c0d7d6,#739cac 45%,#285767)',
  },
  night: {
    nameKey: 'demoVariants.wtWallNight',
    colors: [
      '#7C8AAB',
      '#617B9D',
      '#4C657F',
      '#3C556C',
      '#1D3546',
      '#3A6578',
      '#9AA9CA',
    ],
    orb: 'linear-gradient(150deg,#929fbc,#496a82 46%,#223c4b)',
  },
  cloud: {
    nameKey: 'demoVariants.wtWallCloud',
    colors: [
      '#F0EFF1',
      '#D9DEE5',
      '#B8C5CF',
      '#A3B5C0',
      '#718F98',
      '#9AB4C1',
      '#F3F1E9',
    ],
    orb: 'linear-gradient(150deg,#f1eff3,#c1cdd6 48%,#88a5ae)',
  },
} as const satisfies Record<string, WtWallpaper>;

export type WtWallpaperId = keyof typeof WALLPAPERS;
export const WALLPAPER_IDS = Object.keys(WALLPAPERS) as WtWallpaperId[];

export type WtMotionId = 'silk' | 'spring' | 'precise';

export const MOTIONS: Record<
  WtMotionId,
  {
    nameKey: TranslationKey;
    duration: number;
    elasticity: number;
    path: string;
  }
> = {
  silk: {
    nameKey: 'demoVariants.wtMotionSilk',
    duration: 760,
    elasticity: 4,
    path: 'M2 34C18 34 11 4 59 4h25',
  },
  spring: {
    nameKey: 'demoVariants.wtMotionSpring',
    duration: 880,
    elasticity: 18,
    path: 'M2 34C28 34 10-5 37 4S53 8 62 4h22',
  },
  precise: {
    nameKey: 'demoVariants.wtMotionPrecise',
    duration: 360,
    elasticity: 0,
    path: 'M2 34C36 34 14 4 64 4h20',
  },
};

export const ACCENTS: readonly string[] = [
  '#327B82',
  '#4A6FA5',
  '#7A5BA6',
  '#B0605A',
  '#A67C2E',
  '#3F7A58',
];

export type WtTheme = 'light' | 'dark' | 'auto';

export type WtSettings = {
  theme: WtTheme;
  accent: string;
  motion: WtMotionId;
  reducedMotion: boolean;
  gap: number;
  radius: number;
  wallpaperBlur: number;
  /** The pane out of focus in a split dims (depth, without blur). */
  focusBlur: boolean;
  /** The introduction brings the tabs in one at a time. */
  introReveal: boolean;
  /**
   * An applied Branding Studio kit lends its colour, fonts and mark
   * (`brand.ts`); off keeps Warmthunder's own accent under every kit.
   */
  followBrand: boolean;
};

export const DEFAULT_SETTINGS: WtSettings = {
  theme: 'light',
  accent: '#327B82',
  motion: 'silk',
  reducedMotion: false,
  gap: 16,
  radius: 17,
  wallpaperBlur: 19,
  focusBlur: true,
  introReveal: true,
  followBrand: true,
};

/** Bounds for the numeric settings. */
export const SETTING_RANGES = {
  gap: [6, 32],
  radius: [5, 30],
  wallpaperBlur: [0, 38],
} as const;

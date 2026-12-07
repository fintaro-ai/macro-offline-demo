/**
 * What Warmthunder offers: its windows, wallpapers, motions, accents and
 * default settings. Plain data, no UI.
 *
 * Two kinds of window show the two ways to use Macro:
 * - `live`: the real Macro app at `route`, in a same-origin frame (Macro
 *   inside a shell of its own);
 * - `native`: a view of the kit's own over Macro's endpoints
 *   (`data/macro-backend.ts`: Macro as the backend).
 */
import type { TranslationKey } from '@app/lib/i18n';
import type { IconName } from './icons';

export type WtWindowKind = 'live' | 'native';
export type WtNativeView = 'board' | 'notes' | 'agenda';

export type WtWindowDef = {
  id: string;
  kind: WtWindowKind;
  /** The app route a live window opens. */
  route?: string;
  /** The kit's own view a native window renders. */
  view?: WtNativeView;
  color: string;
  icon: IconName;
  nameKey: TranslationKey;
  moodKey: TranslationKey;
};

export const WINDOWS: readonly WtWindowDef[] = [
  {
    id: 'mail',
    kind: 'live',
    route: '/mail',
    color: '#91B5CA',
    icon: 'mail',
    nameKey: 'demoVariants.wtWindowMail',
    moodKey: 'demoVariants.wtMoodMail',
  },
  {
    id: 'documents',
    kind: 'live',
    route: '/drive',
    color: '#A7C4B2',
    icon: 'document',
    nameKey: 'demoVariants.wtWindowDocuments',
    moodKey: 'demoVariants.wtMoodDocuments',
  },
  {
    id: 'channels',
    kind: 'live',
    route: '/channels',
    color: '#B5ACCE',
    icon: 'chat',
    nameKey: 'demoVariants.wtWindowChannels',
    moodKey: 'demoVariants.wtMoodChannels',
  },
  {
    id: 'tasks',
    kind: 'live',
    route: '/tasks',
    color: '#D7BC82',
    icon: 'tasks',
    nameKey: 'demoVariants.wtWindowTasks',
    moodKey: 'demoVariants.wtMoodTasks',
  },
  {
    id: 'calendar',
    kind: 'live',
    route: '/calendar/week',
    color: '#D4A295',
    icon: 'calendar',
    nameKey: 'demoVariants.wtWindowCalendar',
    moodKey: 'demoVariants.wtMoodCalendar',
  },
  {
    id: 'board',
    kind: 'native',
    view: 'board',
    color: '#93C7BC',
    icon: 'check',
    nameKey: 'demoVariants.wtWindowBoard',
    moodKey: 'demoVariants.wtMoodBoard',
  },
  {
    id: 'notes',
    kind: 'native',
    view: 'notes',
    color: '#B7D6DC',
    icon: 'note',
    nameKey: 'demoVariants.wtWindowNotes',
    moodKey: 'demoVariants.wtMoodNotes',
  },
  {
    id: 'agenda',
    kind: 'native',
    view: 'agenda',
    color: '#627695',
    icon: 'agenda',
    nameKey: 'demoVariants.wtWindowAgenda',
    moodKey: 'demoVariants.wtMoodAgenda',
  },
];

const BY_ID = new Map(WINDOWS.map((def) => [def.id, def]));

export function windowDef(id: string): WtWindowDef | undefined {
  return BY_ID.get(id);
}

/** The 1-based number Alt+number focuses. */
export function windowNumber(id: string): number {
  return WINDOWS.findIndex((def) => def.id === id) + 1;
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
  stageLabels: boolean;
  dockMagnify: boolean;
  /** Windows out of focus soften and dim (depth of field). */
  focusBlur: boolean;
  /** The introduction builds the desktop up one window at a time. */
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
  stageLabels: true,
  dockMagnify: true,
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

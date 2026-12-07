import { err, ok, type Result } from 'neverthrow';
import { z } from 'zod';
import { isColorHex } from './color';
import type { BrandKit, ColorHex, UploadedFont } from './types';

// Validates kits where they cross a boundary: imported brand.json files,
// the persisted brand state and the boot snapshot. The TypeScript contract in
// types.ts stays the source of truth; this mirrors it.

const colorHex = z.custom<ColorHex>(
  (value) => typeof value === 'string' && isColorHex(value),
  { message: 'expected a #rrggbb or #rrggbbaa colour' }
);

const colorScale = z.object({
  '50': colorHex,
  '100': colorHex,
  '200': colorHex,
  '300': colorHex,
  '400': colorHex,
  '500': colorHex,
  '600': colorHex,
  '700': colorHex,
  '800': colorHex,
  '900': colorHex,
  '950': colorHex,
});

const localized = z.object({
  de: z.string().optional(),
  en: z.string().optional(),
});

const fontRef = z.object({
  family: z.string().min(1),
  source: z.enum(['bundled', 'uploaded', 'system']),
  fileIds: z.array(z.string()).optional(),
  weights: z.array(z.number()).optional(),
  fallback: z.string().optional(),
});

const brandLogo = z.object({
  svg: z.string().optional(),
  dataUrl: z
    .string()
    .refine((value) => value.startsWith('data:'), 'logos must be data: URLs')
    .optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  wordmark: z
    .object({
      text: z.string(),
      fontFamily: z.string().optional(),
      weight: z.number().optional(),
      letterSpacing: z.number().optional(),
      case: z.enum(['as-is', 'upper', 'lower']).optional(),
    })
    .optional(),
});

const themeColors = z.object({
  background: colorHex,
  surface: colorHex,
  surfaceRaised: colorHex,
  border: colorHex,
  text: colorHex,
  textMuted: colorHex,
  textInverse: colorHex,
  primary: colorHex,
  onPrimary: colorHex,
  accent: colorHex,
  onAccent: colorHex,
  link: colorHex,
  focus: colorHex,
  selection: colorHex,
  success: colorHex,
  warning: colorHex,
  danger: colorHex,
});

export const brandKitSchema = z.object({
  schema: z.literal('macro-demo-brandkit/1'),
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'kit ids are lower-case slugs'),
  name: z.string().min(1),
  appName: z.string().min(1),
  claim: localized.optional(),
  status: z.enum(['approved', 'proposal', 'imported', 'custom', 'original']),
  statusNote: localized.optional(),
  source: z
    .object({
      kind: z.enum(['preset', 'website', 'upload', 'manual']),
      url: z.string().optional(),
      importedAt: z.string().optional(),
      notes: z.array(z.string()).optional(),
    })
    .optional(),
  logos: z.object({
    icon: brandLogo.optional(),
    wordmark: brandLogo.optional(),
    mono: brandLogo.optional(),
    inverted: brandLogo.optional(),
    favicon: brandLogo.optional(),
    appIcon192: brandLogo.optional(),
    appIcon512: brandLogo.optional(),
  }),
  colors: z.object({
    primary: colorHex,
    secondary: colorHex.optional(),
    accent: colorHex.optional(),
    neutral: colorHex.optional(),
    success: colorHex.optional(),
    warning: colorHex.optional(),
    danger: colorHex.optional(),
    info: colorHex.optional(),
    scales: z
      .object({
        primary: colorScale.optional(),
        secondary: colorScale.optional(),
        accent: colorScale.optional(),
        neutral: colorScale.optional(),
      })
      .optional(),
  }),
  themes: z.object({ light: themeColors, dark: themeColors }),
  typography: z.object({
    heading: fontRef,
    body: fontRef,
    mono: fontRef,
    baseSize: z.number().min(10).max(24).optional(),
    scaleRatio: z.number().min(1).max(2).optional(),
    headingWeight: z.number().optional(),
    bodyWeight: z.number().optional(),
  }),
  shape: z.object({
    radius: z.number().min(0).max(48),
    density: z.enum(['compact', 'default', 'comfortable']),
    borderWidth: z.number().min(0).max(4).optional(),
    shadow: z.enum(['none', 'soft', 'default', 'strong']).optional(),
    controls: z.enum(['pill', 'rounded', 'square']).optional(),
    primaryButton: z.enum(['neutral', 'brand', 'accent']).optional(),
  }),
  voice: z
    .object({
      tone: localized.optional(),
      doList: z.array(z.string()).optional(),
      dontList: z.array(z.string()).optional(),
    })
    .optional(),
  demo: z
    .object({
      preset: z.string().optional(),
      hide: z.array(z.string()).optional(),
      show: z.array(z.string()).optional(),
    })
    .optional(),
  extras: z.record(z.string(), z.unknown()).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
}) satisfies z.ZodType<BrandKit>;

export const uploadedFontSchema = z.object({
  id: z.string().min(1),
  family: z.string().min(1),
  fileName: z.string(),
  format: z.enum(['woff2', 'woff', 'truetype', 'opentype']),
  weight: z.string(),
  style: z.enum(['normal', 'italic']),
  base64: z.string(),
  size: z.number(),
  createdAt: z.string(),
}) satisfies z.ZodType<UploadedFont>;

export type KitParseError =
  | { kind: 'invalid-json' }
  | { kind: 'invalid-kit'; issues: string[] };

function issuesOf(error: z.ZodError): string[] {
  return error.issues.map(
    (issue) => `${issue.path.join('.') || 'kit'}: ${issue.message}`
  );
}

/** A kit (or a list of kits) from brand.json text. */
export function parseKitJson(text: string): Result<BrandKit[], KitParseError> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return err({ kind: 'invalid-json' });
  }

  const list = Array.isArray(value) ? value : [value];
  const kits: BrandKit[] = [];
  for (const entry of list) {
    const parsed = brandKitSchema.safeParse(entry);
    if (!parsed.success) {
      return err({ kind: 'invalid-kit', issues: issuesOf(parsed.error) });
    }
    kits.push(parsed.data);
  }
  return ok(kits);
}

/** `value` as a kit, or `undefined` when it is not one (persisted data). */
export function readKit(value: unknown): BrandKit | undefined {
  const parsed = brandKitSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

export function readUploadedFont(value: unknown): UploadedFont | undefined {
  const parsed = uploadedFontSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

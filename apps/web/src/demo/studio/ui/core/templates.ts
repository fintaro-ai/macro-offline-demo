// The brand guide and branded templates, as Markdown documents in the
// interface language. Everything is built from the kit; the copy is t().
import { formatLocale, t } from '@app/lib/i18n';
import {
  contrastMatrix,
  contrastRatio,
  formatRatio,
  typeScale,
} from '../../engine';
import type { BrandKit, ThemeMode } from '../../engine/types';
import { localized } from '../kit-text';
import { COLOR_ROLES, colorRoleLabel, modeLabel, pairLabel } from '../labels';

export const TEMPLATE_IDS = [
  'letterhead',
  'signature',
  'presentation',
  'social',
  'businessCard',
  'offer',
] as const;

export type TemplateId = (typeof TEMPLATE_IDS)[number];

export type TemplateDocument = { title: string; markdown: string };

export function templateLabel(id: TemplateId): string {
  const labels: Record<TemplateId, () => string> = {
    letterhead: () => t('brandingStudio.templateLetterhead'),
    signature: () => t('brandingStudio.templateSignature'),
    presentation: () => t('brandingStudio.templatePresentation'),
    social: () => t('brandingStudio.templateSocial'),
    businessCard: () => t('brandingStudio.templateBusinessCard'),
    offer: () => t('brandingStudio.templateOffer'),
  };
  return labels[id]();
}

function claimOf(kit: BrandKit): string {
  return localized(kit.claim) ?? '';
}

function levelOf(ratio: number): string {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return t('brandingStudio.tplLargeOnly');
  return t('brandingStudio.levelFail');
}

function colorTable(kit: BrandKit): string {
  const rows = COLOR_ROLES.flatMap((role) => {
    const value = kit.colors[role];
    if (!value) return [];
    const onWhite = contrastRatio(value, '#ffffff');
    const onBlack = contrastRatio(value, '#000000');
    return [
      `| ${colorRoleLabel(role)} | \`${value}\` | ${formatRatio(onWhite)} (${levelOf(onWhite)}) | ${formatRatio(onBlack)} (${levelOf(onBlack)}) |`,
    ];
  });
  return [
    `| ${t('brandingStudio.tplColumnRole')} | Hex | ${t('brandingStudio.tplOnWhite')} | ${t('brandingStudio.tplOnBlack')} |`,
    '| --- | --- | --- | --- |',
    ...rows,
  ].join('\n');
}

function themeTable(kit: BrandKit, mode: ThemeMode): string {
  const rows = contrastMatrix(kit.themes[mode])
    .filter((entry) => entry.usage !== 'decorative')
    .map(
      (entry) =>
        `| ${pairLabel(entry.id)} | \`${entry.foregroundColor}\` / \`${entry.backgroundColor}\` | ${formatRatio(entry.result.ratio)} | ${entry.level === 'fail' ? t('brandingStudio.levelFail') : entry.level.toUpperCase()} | ${Math.round(entry.result.apcaLc)} |`
    );
  return [
    `| ${t('brandingStudio.contrastPair')} | ${t('brandingStudio.tplColors')} | ${t('brandingStudio.contrastRatio')} | ${t('brandingStudio.contrastLevel')} | APCA Lc |`,
    '| --- | --- | --- | --- | --- |',
    ...rows,
  ].join('\n');
}

function list(items: readonly string[] | undefined, fallback: string): string {
  const entries = items && items.length > 0 ? items : [fallback];
  return entries.map((item) => `- ${item}`).join('\n');
}

/** The brand guide: logo use, palette with contrast values, type, voice, do's and don'ts. */
export function brandGuide(kit: BrandKit): TemplateDocument {
  const sizes = typeScale(kit);
  const markdown = [
    `> ${claimOf(kit) || kit.appName}`,
    localized(kit.statusNote) ? `**${localized(kit.statusNote)}**` : '',
    `## ${t('brandingStudio.tplLogo')}`,
    t('brandingStudio.tplLogoText', { name: kit.appName }),
    list(
      [
        t('brandingStudio.tplLogoRule1'),
        t('brandingStudio.tplLogoRule2'),
        t('brandingStudio.tplLogoRule3'),
        t('brandingStudio.tplLogoRule4'),
      ],
      ''
    ),
    `## ${t('brandingStudio.tplPalette')}`,
    colorTable(kit),
    `## ${t('brandingStudio.tplThemes')}`,
    ...(['light', 'dark'] as const).flatMap((mode) => [
      `### ${modeLabel(mode)}`,
      themeTable(kit, mode),
    ]),
    `## ${t('brandingStudio.sectionTypography')}`,
    list(
      [
        `${t('brandingStudio.fontHeading')}: ${kit.typography.heading.family} (${kit.typography.headingWeight ?? 600})`,
        `${t('brandingStudio.fontBody')}: ${kit.typography.body.family} (${kit.typography.bodyWeight ?? 400})`,
        `${t('brandingStudio.fontMono')}: ${kit.typography.mono.family}`,
        `${t('brandingStudio.tplTypeScale')}: ${Object.entries(sizes)
          .map(([name, size]) => `${name} ${size} px`)
          .join(' · ')}`,
      ],
      ''
    ),
    `## ${t('brandingStudio.sectionShapes')}`,
    list(
      [
        `${t('brandingStudio.radius')}: ${kit.shape.radius} px`,
        `${t('brandingStudio.density')}: ${kit.shape.density}`,
        `${t('brandingStudio.borderWidth')}: ${kit.shape.borderWidth ?? 1} px`,
      ],
      ''
    ),
    `## ${t('brandingStudio.brandVoice')}`,
    localized(kit.voice?.tone) ?? t('brandingStudio.tplNoTone'),
    `### ${t('brandingStudio.doList')}`,
    list(kit.voice?.doList, t('brandingStudio.tplDoDefault')),
    `### ${t('brandingStudio.dontList')}`,
    list(kit.voice?.dontList, t('brandingStudio.tplDontDefault')),
  ]
    .filter(Boolean)
    .join('\n\n');
  return {
    title: t('brandingStudio.tplGuideTitle', { name: kit.appName }),
    markdown,
  };
}

/** One template, filled with the kit's name, claim and colors. */
export function templateDocument(
  kit: BrandKit,
  id: TemplateId
): TemplateDocument {
  const name = kit.appName;
  const claim = claimOf(kit);
  const primary = kit.themes.light.primary;
  const accent = kit.themes.light.accent;
  const date = new Intl.DateTimeFormat(formatLocale(), {
    dateStyle: 'long',
  }).format(new Date());
  const builders: Record<TemplateId, () => string> = {
    letterhead: () =>
      [
        `**${name}**${claim ? ` · ${claim}` : ''}`,
        t('brandingStudio.tplAddress'),
        '---',
        t('brandingStudio.tplRecipient'),
        date,
        `**${t('brandingStudio.tplSubject')}**`,
        t('brandingStudio.tplLetterBody'),
        t('brandingStudio.tplRegards'),
        `${t('brandingStudio.tplSender')}\n${name}`,
        '---',
        t('brandingStudio.tplFooter', { name }),
      ].join('\n\n'),
    signature: () =>
      [
        `**${t('brandingStudio.tplSender')}**`,
        t('brandingStudio.tplSenderRole'),
        `**${name}**${claim ? ` – ${claim}` : ''}`,
        t('brandingStudio.tplContactLine'),
        t('brandingStudio.tplSignatureNote', { color: primary }),
      ].join('\n'),
    presentation: () =>
      [
        t('brandingStudio.tplDeckIntro', { name, primary, accent }),
        ...[
          t('brandingStudio.tplSlideTitle', { name }),
          t('brandingStudio.tplSlideAgenda'),
          t('brandingStudio.tplSlideProblem'),
          t('brandingStudio.tplSlideSolution', { name }),
          t('brandingStudio.tplSlideNumbers'),
          t('brandingStudio.tplSlideNext'),
        ].map((slide, index) => `${index + 1}. ${slide}`),
      ].join('\n'),
    social: () =>
      [
        t('brandingStudio.tplSocialSpec', { primary, accent }),
        `> ${claim || name}`,
        t('brandingStudio.tplSocialText', { name }),
        `#${name.replace(/\s+/g, '')} #DACH`,
      ].join('\n\n'),
    businessCard: () =>
      [
        t('brandingStudio.tplCardSpec'),
        `### ${t('brandingStudio.tplFront')}`,
        `**${name}**${claim ? `\n${claim}` : ''}`,
        `### ${t('brandingStudio.tplBack')}`,
        `${t('brandingStudio.tplSender')}\n${t('brandingStudio.tplSenderRole')}\n${t('brandingStudio.tplContactLine')}`,
      ].join('\n\n'),
    offer: () =>
      [
        `**${name}** · ${t('brandingStudio.tplOfferNumber')}`,
        t('brandingStudio.tplRecipient'),
        date,
        t('brandingStudio.tplOfferIntro'),
        [
          `| ${t('brandingStudio.tplPosition')} | ${t('brandingStudio.tplService')} | ${t('brandingStudio.tplQuantity')} | ${t('brandingStudio.tplPrice')} |`,
          '| --- | --- | --- | --- |',
          `| 1 | ${t('brandingStudio.tplItemLicence')} | 120 | 94.800,00 € |`,
          `| 2 | ${t('brandingStudio.tplItemOnboarding')} | 1 | 12.960,00 € |`,
          `| 3 | ${t('brandingStudio.tplItemSupport')} | 1 | 6.000,00 € |`,
          `| | **${t('brandingStudio.tplTotal')}** | | **113.760,00 €** |`,
        ].join('\n'),
        t('brandingStudio.tplOfferTerms'),
        t('brandingStudio.tplRegards'),
        `${t('brandingStudio.tplSender')}\n${name}`,
      ].join('\n\n'),
  };
  return {
    title: t('brandingStudio.tplDocumentTitle', {
      template: templateLabel(id),
      name,
    }),
    markdown: builders[id](),
  };
}

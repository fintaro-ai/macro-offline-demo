// The printable brand guide: one HTML page in the kit's colors and fonts,
// for the browser's print dialog (PDF) and the brand kit ZIP.
import { interfaceLanguage, t } from '@app/lib/i18n';
import {
  contrastMatrix,
  contrastRatio,
  fontFamilyValue,
  formatRatio,
  markSvg,
  typeScale,
} from '../../engine';
import type { BrandKit } from '../../engine/types';
import { localized } from '../kit-text';
import { COLOR_ROLES, colorRoleLabel, modeLabel, pairLabel } from '../labels';

function escapeHtml(value: string): string {
  return value.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/** The guide as a standalone HTML document; `fontCss` makes its fonts load. */
export function brandGuideHtml(kit: BrandKit, fontCss = ''): string {
  const light = kit.themes.light;
  const heading = fontFamilyValue(kit.typography.heading);
  const body = fontFamilyValue(kit.typography.body);
  const sizes = typeScale(kit);
  const claim = localized(kit.claim) ?? '';

  const swatches = COLOR_ROLES.flatMap((role) => {
    const value = kit.colors[role];
    if (!value) return [];
    return [
      `<figure class="swatch"><span style="background:${value}"></span><figcaption><strong>${escapeHtml(colorRoleLabel(role))}</strong><br><code>${value}</code><br>${escapeHtml(t('brandingStudio.tplOnWhite'))} ${formatRatio(contrastRatio(value, '#ffffff'))} · ${escapeHtml(t('brandingStudio.tplOnBlack'))} ${formatRatio(contrastRatio(value, '#000000'))}</figcaption></figure>`,
    ];
  }).join('');

  const contrastTables = (['light', 'dark'] as const)
    .map((mode) => {
      const rows = contrastMatrix(kit.themes[mode])
        .filter((entry) => entry.usage !== 'decorative')
        .map(
          (entry) =>
            `<tr><td><span class="pair" style="color:${entry.foregroundColor};background:${entry.backgroundColor}">Aa</span></td><td>${escapeHtml(pairLabel(entry.id))}</td><td>${formatRatio(entry.result.ratio)}</td><td>${entry.level === 'fail' ? escapeHtml(t('brandingStudio.levelFail')) : entry.level.toUpperCase()}</td><td>${Math.round(entry.result.apcaLc)}</td></tr>`
        )
        .join('');
      return `<h3>${escapeHtml(modeLabel(mode))}</h3><table><thead><tr><th></th><th>${escapeHtml(t('brandingStudio.contrastPair'))}</th><th>${escapeHtml(t('brandingStudio.contrastRatio'))}</th><th>${escapeHtml(t('brandingStudio.contrastLevel'))}</th><th>APCA Lc</th></tr></thead><tbody>${rows}</tbody></table>`;
    })
    .join('');

  const voice = [localized(kit.voice?.tone) ?? t('brandingStudio.tplNoTone')];
  const listItems = (items: readonly string[] | undefined, fallback: string) =>
    (items && items.length > 0 ? items : [fallback])
      .map((item) => `<li>${escapeHtml(item)}</li>`)
      .join('');

  return `<!doctype html>
<html lang="${interfaceLanguage() === 'de' ? 'de' : 'en'}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(t('brandingStudio.tplGuideTitle', { name: kit.appName }))}</title>
<style>
${fontCss}
@page { size: A4; margin: 18mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: ${body}; color: ${light.text}; background: #ffffff; font-size: ${sizes.base}px; line-height: 1.5; }
main { max-width: 860px; margin: 0 auto; padding: 32px; }
h1, h2, h3 { font-family: ${heading}; font-weight: ${kit.typography.headingWeight ?? 600}; color: ${light.primary}; line-height: 1.2; }
h1 { font-size: ${sizes['3xl']}px; margin: 0; }
h2 { font-size: ${sizes.xl}px; margin: 32px 0 12px; border-bottom: 2px solid ${light.primary}; padding-bottom: 4px; break-after: avoid; }
h3 { font-size: ${sizes.lg}px; margin: 20px 0 8px; }
header { display: flex; align-items: center; gap: 20px; padding: 24px; border-radius: ${kit.shape.radius * 2}px; background: ${light.primary}; color: ${light.onPrimary}; }
header h1 { color: ${light.onPrimary}; }
header .mark { width: 64px; height: 64px; color: ${light.onPrimary}; }
.swatches { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; }
.swatch { margin: 0; break-inside: avoid; }
.swatch span { display: block; height: 64px; border-radius: ${kit.shape.radius}px; border: 1px solid rgb(0 0 0 / 0.1); }
.swatch figcaption { font-size: ${sizes.sm}px; margin-top: 6px; }
table { width: 100%; border-collapse: collapse; font-size: ${sizes.sm}px; break-inside: auto; }
th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid ${light.border}; }
tr { break-inside: avoid; }
.pair { display: inline-block; padding: 2px 8px; border-radius: 4px; font-weight: 600; }
code { font-family: ${fontFamilyValue(kit.typography.mono)}; }
.type p { margin: 4px 0; }
</style>
</head>
<body>
<main>
<header><div class="mark">${markSvg(kit)}</div><div><h1>${escapeHtml(kit.appName)}</h1><div>${escapeHtml(claim)}</div></div></header>
${localized(kit.statusNote) ? `<p><strong>${escapeHtml(localized(kit.statusNote) ?? '')}</strong></p>` : ''}
<h2>${escapeHtml(t('brandingStudio.tplLogo'))}</h2>
<p>${escapeHtml(t('brandingStudio.tplLogoText', { name: kit.appName }))}</p>
<ul>${listItems([t('brandingStudio.tplLogoRule1'), t('brandingStudio.tplLogoRule2'), t('brandingStudio.tplLogoRule3'), t('brandingStudio.tplLogoRule4')], '')}</ul>
<h2>${escapeHtml(t('brandingStudio.tplPalette'))}</h2>
<div class="swatches">${swatches}</div>
<h2>${escapeHtml(t('brandingStudio.tplThemes'))}</h2>
${contrastTables}
<h2>${escapeHtml(t('brandingStudio.sectionTypography'))}</h2>
<div class="type">
<p style="font-family:${escapeHtml(heading)};font-size:${sizes['2xl']}px;font-weight:${kit.typography.headingWeight ?? 600}">${escapeHtml(kit.typography.heading.family)}</p>
<p style="font-family:${escapeHtml(body)}">${escapeHtml(kit.typography.body.family)} · ${escapeHtml(t('brandingStudio.previewBody'))}</p>
<p><code>${escapeHtml(kit.typography.mono.family)} · 0123456789</code></p>
<p>${escapeHtml(t('brandingStudio.tplTypeScale'))}: ${Object.entries(sizes)
    .map(([name, size]) => `${name} ${size} px`)
    .join(' · ')}</p>
</div>
<h2>${escapeHtml(t('brandingStudio.brandVoice'))}</h2>
<p>${escapeHtml(voice.join(' '))}</p>
<h3>${escapeHtml(t('brandingStudio.doList'))}</h3>
<ul>${listItems(kit.voice?.doList, t('brandingStudio.tplDoDefault'))}</ul>
<h3>${escapeHtml(t('brandingStudio.dontList'))}</h3>
<ul>${listItems(kit.voice?.dontList, t('brandingStudio.tplDontDefault'))}</ul>
</main>
</body>
</html>
`;
}

/** Opens the print dialog for an HTML page through a hidden frame (Save as PDF). */
export function printHtml(html: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.position = 'fixed';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  frame.srcdoc = html;
  frame.onload = () => {
    const view = frame.contentWindow;
    if (!view) return;
    view.addEventListener('afterprint', () => frame.remove());
    view.focus();
    view.print();
  };
  document.body.append(frame);
}

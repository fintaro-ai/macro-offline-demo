import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../engine/contrast';
import { contrastMatrix } from '../engine/matrix';
import { readKit } from '../engine/schema';
import type { BrandKit } from '../engine/types';
import { type BrandCheck, createBrandKit, readsAs, recolorSvg } from './create';
import type { FetchedResource } from './site';

const NOW = new Date('2026-12-07T10:00:00.000Z');

// A fictional company page: brand variables, a dark inline wordmark in the
// header, a heading face the studio ships.
const PAGE = `<!doctype html>
<html lang="de">
<head>
  <title>Werkstattplanung | Lindgrün</title>
  <meta property="og:site_name" content="Lindgrün">
  <meta name="theme-color" content="#0f7a5c">
  <style>
    :root { --brand: #0f7a5c; --ink: #17211d; }
    body { font-family: "Manrope", sans-serif; color: var(--ink); background: #ffffff; }
    h1, h2 { font-family: "Manrope", sans-serif; font-weight: 700; }
    .button { background: var(--brand); color: #ffffff; border-radius: 10px; }
    a { color: var(--brand); }
  </style>
</head>
<body>
  <header>
    <a class="logo" href="/" aria-label="Lindgrün Startseite">
      <svg viewBox="0 0 200 40" width="200" height="40"><path d="M0 0h40v40H0z" fill="#0f7a5c"/><path d="M50 10h150v20H50z" fill="#17211d"/></svg>
    </a>
  </header>
  <main>
    <h1>Werkstätten planen, ohne Zettel.</h1>
    <a class="button" href="/demo">Demo anfragen</a>
  </main>
</body>
</html>`;

const WHITE_LOGO =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 30"><path d="M0 0h120v30H0z" fill="#ffffff"/></svg>';

// An intersection, not Extract: the two contrast checks share one member.
function check<T extends BrandCheck['id']>(
  checks: readonly BrandCheck[],
  id: T
): BrandCheck & { id: T } {
  const found = checks.find((entry) => entry.id === id);
  if (!found) throw new Error(`no ${id} check`);
  return found as BrandCheck & { id: T };
}

function expectReadable(kit: BrandKit) {
  for (const mode of ['light', 'dark'] as const) {
    for (const entry of contrastMatrix(kit.themes[mode])) {
      if (entry.usage === 'decorative') continue;
      const target = entry.usage === 'text' ? 4.5 : 3;
      expect(entry.result.ratio, `${mode} ${entry.id}`).toBeGreaterThanOrEqual(
        target
      );
    }
  }
}

describe('recolorSvg', () => {
  it('paints every colour, gradients and style rules included', () => {
    const svg =
      '<svg viewBox="0 0 10 10"><style>.a{fill:#123456;stroke:url(#g)}</style><path class="a" d="M0 0h1"/><path fill="#ff0000" stroke="none" d="M0 0h1"/><stop stop-color="#00ff00"/></svg>';
    const white = recolorSvg(svg, '#ffffff');
    expect(white).toContain('<svg viewBox="0 0 10 10" fill="#ffffff">');
    expect(white).toContain('.a{fill:#ffffff;stroke:#ffffff}');
    expect(white).toContain('fill="#ffffff" stroke="none"');
    expect(white).toContain('stop-color="#ffffff"');
    expect(white).not.toMatch(/#123456|#ff0000|#00ff00|url\(/);
  });

  it('leaves masks alone, so cut-outs stay cut out', () => {
    const svg =
      '<svg fill="#333333"><mask id="m"><rect fill="white"/><circle fill="black"/></mask><rect fill="#333333" mask="url(#m)"/></svg>';
    const white = recolorSvg(svg, '#ffffff');
    expect(white).toContain('<rect fill="white"/><circle fill="black"/>');
    expect(white).toContain('<svg fill="#ffffff">');
    expect(white).toContain('<rect fill="#ffffff" mask="url(#m)"/>');
  });
});

describe('readsAs', () => {
  it('accepts a lightness shift of the same hue and refuses another hue', () => {
    expect(readsAs('#0b6b50', '#0f7a5c')).toBe(true);
    expect(readsAs('#2f5bd3', '#0f7a5c')).toBe(false);
    expect(readsAs('#333333', '#111111')).toBe(true);
  });
});

describe('createBrandKit', () => {
  it('builds a complete, valid kit from pasted page source', async () => {
    const { kit, report } = await createBrandKit({
      html: PAGE,
      url: 'lindgruen.example',
      now: NOW,
    });

    expect(readKit(JSON.parse(JSON.stringify(kit)))).not.toBeNull();
    expect(kit.name).toBe('Lindgrün');
    expect(kit.appName).toBe('Lindgrün');
    expect(kit.status).toBe('custom');
    expect(kit.source).toMatchObject({
      kind: 'website',
      url: 'https://lindgruen.example/',
    });
    expect(kit.colors.primary).toBe('#0f7a5c');
    expect(kit.typography.heading.family).toBe('Manrope');
    expect(kit.shape.radius).toBe(10);
    expect(kit.shape.primaryButton).toBe('brand');

    // Logo top left, a white twin for the dark sidebar.
    expect(kit.logos.wordmark?.svg).toContain('#0f7a5c');
    expect(kit.logos.inverted?.svg).toContain('fill="#ffffff"');
    expect(kit.logos.inverted?.svg).not.toContain('#17211d');

    expect(check(report.checks, 'logo').status).toBe('fixed');
    expect(check(report.checks, 'logo').ratio).toBeGreaterThanOrEqual(3);
    expect(check(report.checks, 'primary')).toMatchObject({
      status: 'fixed',
      source: 'website',
    });
    expect(check(report.checks, 'font')).toMatchObject({
      status: 'pass',
      source: 'website',
      family: 'Manrope',
    });
    expect(report.fixes).toContainEqual({ kind: 'invertedLogo' });
    expect(report.fixes).toContainEqual({ kind: 'primaryButton' });
    expectReadable(kit);
    expect(kit.extras?.brandCheck).toMatchObject({ version: 1 });
  });

  it('fixes a brand colour too light for controls and says what it changed', async () => {
    const { kit, report } = await createBrandKit({
      name: 'Sonnwend Bau',
      colors: { primary: '#ffd400' },
      font: 'outfit',
      now: NOW,
    });

    expect(kit.id).toBe('sonnwend-bau');
    expect(kit.colors.primary).toBe('#ffd400');
    expect(kit.themes.light.primary).not.toBe('#ffd400');
    expect(
      contrastRatio(kit.themes.light.primary, kit.themes.light.surface)
    ).toBeGreaterThanOrEqual(3);

    const primaryFix = report.fixes.find(
      (fix) =>
        fix.kind === 'contrast' &&
        fix.mode === 'light' &&
        fix.token === 'primary'
    );
    expect(primaryFix).toMatchObject({
      from: '#ffd400',
      to: kit.themes.light.primary,
      target: 3,
    });
    if (primaryFix?.kind !== 'contrast') throw new Error('no contrast fix');
    expect(primaryFix.before).toBeLessThan(3);
    expect(primaryFix.after).toBeGreaterThanOrEqual(3);

    expect(check(report.checks, 'contrastUi').status).toBe('fixed');
    expect(check(report.checks, 'contrastText').failing).toBe(0);
    expect(check(report.checks, 'primary').source).toBe('input');
    expect(check(report.checks, 'font')).toMatchObject({
      status: 'pass',
      source: 'input',
      family: 'Outfit',
    });
    expect(kit.typography.heading.family).toBe('Outfit');
    // No logo file: the name, set in the brand font, is the wordmark.
    expect(kit.logos.wordmark?.wordmark).toMatchObject({
      text: 'Sonnwend Bau',
      fontFamily: 'Outfit',
    });
    expectReadable(kit);
  });

  it('turns a white logo into the dark-mode file and inks one for light mode', async () => {
    const { kit, report } = await createBrandKit({
      name: 'Nachtfalke',
      logo: { logo: { svg: WHITE_LOGO } },
      colors: { primary: '#5b3fd1' },
      now: NOW,
    });

    expect(kit.logos.inverted?.svg).toBe(WHITE_LOGO);
    expect(kit.logos.wordmark?.svg).not.toContain('#ffffff');
    expect(report.fixes).toContainEqual({ kind: 'darkLogo' });
    expect(check(report.checks, 'logo')).toMatchObject({
      status: 'fixed',
      file: true,
    });
    expect(check(report.checks, 'logo').ratio).toBeGreaterThanOrEqual(3);
    expect(kit.source?.kind).toBe('upload');
  });

  it('keeps a badge logo in dark mode instead of filling its lettering in', async () => {
    const badge =
      '<svg viewBox="0 0 120 40"><rect width="120" height="40" fill="#1d4ed8"/><text x="10" y="28" fill="#ffffff">ACME</text></svg>';
    const { kit, report } = await createBrandKit({
      name: 'Acme Badge',
      logo: { logo: { svg: badge } },
      now: NOW,
    });

    expect(kit.logos.wordmark?.svg).toBe(badge);
    expect(kit.logos.inverted).toBeUndefined();
    expect(report.fixes).not.toContainEqual({ kind: 'invertedLogo' });
    // The blue fill fades into the dark sidebar, so the check says so.
    const logo = check(report.checks, 'logo');
    expect(logo.status).toBe('warn');
    expect(logo.ratio).toBeLessThan(3);
  });

  it('keeps a coloured logo that already stands out on the dark sidebar', async () => {
    const bright =
      '<svg viewBox="0 0 120 30"><path d="M0 0h120v30H0z" fill="#d9480f"/></svg>';
    const { kit, report } = await createBrandKit({
      name: 'Glutorange',
      logo: { logo: { svg: bright } },
      now: NOW,
    });

    expect(kit.logos.wordmark?.svg).toBe(bright);
    expect(kit.logos.inverted).toBeUndefined();
    expect(report.fixes).not.toContainEqual({ kind: 'invertedLogo' });
    expect(check(report.checks, 'logo').status).toBe('pass');
    expect(check(report.checks, 'logo').ratio).toBeGreaterThanOrEqual(3);
  });

  it('uses the black copy of a white raster logo in light mode', async () => {
    const white = {
      dataUrl: 'data:image/png;base64,d2hpdGU=',
      width: 300,
      height: 60,
    };
    const black = {
      dataUrl: 'data:image/png;base64,YmxhY2s=',
      width: 300,
      height: 60,
    };
    const silhouette = {
      dataUrl: 'data:image/png;base64,c2lsaA==',
      width: 300,
      height: 60,
    };
    const { kit, report } = await createBrandKit({
      name: 'Nachtfalke Foto',
      logo: {
        logo: white,
        colors: ['#ffffff'],
        white: silhouette,
        dark: black,
      },
      colors: { primary: '#5b3fd1' },
      now: NOW,
    });

    expect(kit.logos.wordmark).toEqual(black);
    expect(kit.logos.inverted).toEqual(white);
    expect(report.fixes).toContainEqual({ kind: 'darkLogo' });
    expect(check(report.checks, 'logo')).toMatchObject({
      status: 'fixed',
      file: true,
    });
    expect(check(report.checks, 'logo').ratio).toBeGreaterThanOrEqual(3);
  });

  it('uses the white silhouette of a raster logo only when it fades on dark', async () => {
    const navy = {
      dataUrl: 'data:image/png;base64,bmF2eQ==',
      width: 300,
      height: 60,
    };
    const silhouette = {
      dataUrl: 'data:image/png;base64,c2lsaA==',
      width: 300,
      height: 60,
    };
    const dark = await createBrandKit({
      name: 'Tiefsee',
      logo: { logo: navy, colors: ['#0b1f4d'], white: silhouette },
      now: NOW,
    });
    expect(dark.kit.logos.inverted).toEqual(silhouette);
    expect(dark.report.fixes).toContainEqual({ kind: 'invertedLogo' });
    expect(check(dark.report.checks, 'logo').status).toBe('fixed');

    const orange = { ...navy, dataUrl: 'data:image/png;base64,b3Jhbmdl' };
    const bright = await createBrandKit({
      name: 'Glutorange',
      logo: { logo: orange, colors: ['#d9480f'], white: silhouette },
      now: NOW,
    });
    expect(bright.kit.logos.wordmark).toEqual(orange);
    expect(bright.kit.logos.inverted).toBeUndefined();
    expect(check(bright.report.checks, 'logo').status).toBe('pass');
  });

  it('takes the brand colour from an uploaded logo and fills the icon slots from a square one', async () => {
    const square =
      '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="#c2410c"/><path d="M10 20h20" stroke="#1c1917"/></svg>';
    const { kit, report } = await createBrandKit({
      name: 'Glutwerk',
      logo: { logo: { svg: square } },
      now: NOW,
    });

    expect(kit.colors.primary).toBe('#c2410c');
    expect(check(report.checks, 'primary').source).toBe('logo');
    expect(kit.logos.icon?.svg).toBe(square);
    expect(kit.logos.favicon?.svg).toBe(square);
    expect(kit.logos.appIcon512?.svg).toBe(square);
  });

  it('warns when nothing names a colour or font, and still gives a readable kit', async () => {
    const { kit, report } = await createBrandKit({ name: 'Leer', now: NOW });

    expect(check(report.checks, 'primary')).toMatchObject({
      status: 'warn',
      source: 'default',
    });
    expect(check(report.checks, 'font')).toMatchObject({
      status: 'warn',
      source: 'default',
    });
    expectReadable(kit);
  });

  it('carries on without the website when it cannot be loaded', async () => {
    const offline = async (url: string): Promise<FetchedResource> => ({
      url,
      ok: false,
      status: 503,
      contentType: 'text/plain',
      text: async () => '',
      bytes: async () => new Uint8Array(),
    });
    const { kit, report } = await createBrandKit({
      url: 'https://www.bergquelle.example/',
      fetcher: offline,
      colors: { primary: '#1d4ed8' },
      now: NOW,
    });

    expect(report.websiteError).toMatchObject({
      kind: 'fetchFailed',
      status: 503,
    });
    expect(kit.name).toBe('Bergquelle');
    expect(kit.source?.kind).toBe('manual');
    expect(kit.colors.primary).toBe('#1d4ed8');
  });
});

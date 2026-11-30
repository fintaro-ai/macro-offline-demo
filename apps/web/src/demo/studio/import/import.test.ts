import { describe, expect, it } from 'vitest';
import { parseCss } from './css';
import {
  type FetchedResource,
  importBrandFromHtml,
  importBrandFromUrl,
} from './site';
import { sanitizeSvg } from './svg';

// A small company site in the shapes the importer meets in the wild: a logo
// drawn from a sprite symbol whose colour comes from the header's CSS, a
// partner logo it must ignore, brand variables with a dark-mode override,
// a Google Fonts family and a favicon carrying a script.
const PAGE = `<!doctype html>
<html lang="de">
<head>
  <title>Bessere Logistik | Nordwind</title>
  <meta property="og:site_name" content="Nordwind">
  <meta name="theme-color" content="#0b5394">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;700&display=swap">
  <link rel="stylesheet" href="/site.css">
  <script>const fake = "<svg class='logo'></svg>";</script>
</head>
<body>
  <svg style="display:none"><symbol id="wordmark" viewBox="0 0 200 40"><path d="M0 0h200v40H0z" fill="currentColor"/></symbol></svg>
  <header>
    <a class="brand" href="/" aria-label="Nordwind Startseite"><svg viewBox="0 0 200 40"><use href="#wordmark"/></svg></a>
    <button class="menu"><svg class="icon" viewBox="0 0 24 24" width="24" height="24"><path d="M3 6h18M3 12h18" stroke="currentColor"/></svg></button>
  </header>
  <main>
    <h1>Fracht, die ankommt.</h1>
    <a class="button" href="/kontakt">Kontakt</a>
    <section class="partners"><img src="/partner-logo.png" alt="Partner Logo" width="120" height="40"></section>
  </main>
</body>
</html>`;

const SITE_CSS = `
:root { --brand: #0b5394; --ink: #1d2433; }
@media (prefers-color-scheme: dark) { :root { --brand: #6fa8dc; } }
header { background: var(--brand); }
.brand { color: #fff; }
body { font-family: "Plus Jakarta Sans", system-ui, sans-serif; color: var(--ink); background: #fff; }
h1 { font-family: "Plus Jakarta Sans", sans-serif; font-weight: 700; }
.button { background: var(--brand); color: #fff; border-radius: 10px; }
.card { border-radius: 12px; &:hover { background: #eef3f9; } }
`;

const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#0b5394"/><script>alert(1)</script></svg>`;

const FILES: Record<string, { type: string; body: string }> = {
  'https://nordwind.example/': { type: 'text/html', body: PAGE },
  'https://nordwind.example/site.css': { type: 'text/css', body: SITE_CSS },
  'https://nordwind.example/favicon.svg': {
    type: 'image/svg+xml',
    body: FAVICON,
  },
};

async function fakeFetch(url: string): Promise<FetchedResource> {
  const file = FILES[url];
  const body = file?.body ?? '';
  return {
    url,
    ok: Boolean(file),
    status: file ? 200 : 404,
    contentType: file?.type ?? 'text/plain',
    text: async () => body,
    bytes: async () => new TextEncoder().encode(body),
  };
}

describe('importBrandFromUrl', () => {
  it('reads name, claim, colours, fonts, shape and logos from a site', async () => {
    const result = await importBrandFromUrl('nordwind.example', fakeFetch, {
      now: new Date('2026-11-29T00:00:00Z'),
    });
    expect(result.isOk()).toBe(true);
    if (result.isErr()) return;
    const { kit } = result.value;

    expect(kit.appName).toBe('Nordwind');
    expect(kit.claim).toEqual({ de: 'Fracht, die ankommt.' });
    expect(kit.colors.primary).toBe('#0b5394');
    expect(kit.typography.heading.fileIds).toEqual(['plus-jakarta-sans']);
    expect(kit.typography.body.fileIds).toEqual(['plus-jakarta-sans']);
    expect(kit.shape.controls).toBe('rounded');
    expect(kit.shape.radius).toBeGreaterThanOrEqual(10);
    expect(kit.shape.radius).toBeLessThanOrEqual(12);

    // The header logo is white on the brand colour; the kit keeps it for dark
    // surfaces and derives a brand-coloured one for light surfaces.
    expect(kit.logos.inverted?.svg).toContain('color:#fff');
    expect(kit.logos.wordmark?.svg).toContain('color:#0b5394');
    expect(kit.logos.wordmark?.svg).toContain('<symbol');

    expect(kit.logos.favicon?.svg).toContain('#0b5394');
    expect(kit.logos.favicon?.svg).not.toContain('script');
    expect(JSON.stringify(kit.logos)).not.toContain('partner-logo');
  });

  it('reports an unreachable site as an error, not an empty kit', async () => {
    const result = await importBrandFromUrl(
      'https://missing.example/',
      fakeFetch
    );
    expect(result.isErr() && result.error.kind).toBe('fetchFailed');
  });

  it('reads pasted source without any network', async () => {
    const { kit } = await importBrandFromHtml(PAGE, {
      baseUrl: 'https://nordwind.example/',
    });
    expect(kit.appName).toBe('Nordwind');
    expect(kit.colors.primary).toBe('#0b5394');
    expect(kit.logos.wordmark?.svg).toBeDefined();
  });
});

describe('sanitizeSvg', () => {
  it('keeps the drawing and drops anything that could run or load', () => {
    const clean = sanitizeSvg(
      [
        '<svg viewbox="0 0 10 10" onload="alert(1)">',
        '<script>alert(2)</script>',
        '<foreignObject><div>x</div></foreignObject>',
        '<a href="javascript:alert(3)"><rect width="5" height="5"/></a>',
        '<image href="https://tracker.example/pixel.png" width="1" height="1"/>',
        '<lineargradient id="g"><stop offset="0" stop-color="#fff"/></lineargradient>',
        '<rect width="10" height="10" fill="url(#g)" style="fill:url(https://evil.example/p)"/>',
        '</svg>',
      ].join(''),
      { idPrefix: 'k-' }
    );
    expect(clean).toBeDefined();
    expect(clean).not.toMatch(
      /script|onload|foreignObject|javascript|tracker|evil|<a /
    );
    expect(clean).toContain('viewBox="0 0 10 10"');
    expect(clean).toContain('<linearGradient id="k-g">');
    expect(clean).toContain('fill="url(#k-g)"');
    expect(clean).toContain('<rect width="5" height="5"/>');
  });
});

describe('parseCss', () => {
  it('resolves nesting and keeps conditions and font faces', () => {
    const sheet = parseCss(`
      @import url("base.css");
      @font-face { font-family: "Brand"; src: url(/brand.woff2) format("woff2"); }
      .card { color: red; &:hover { color: blue; } @media (prefers-color-scheme: dark) { color: white; } }
    `);
    expect(sheet.imports).toEqual(['base.css']);
    expect(sheet.fontFaces[0]).toMatchObject({
      family: 'Brand',
      sources: ['/brand.woff2'],
    });
    expect(
      sheet.rules.map((rule) => [
        rule.selectors.join(','),
        rule.declarations[0].value,
        rule.conditions.length,
      ])
    ).toEqual([
      ['.card:hover', 'blue', 0],
      ['.card', 'white', 1],
      ['.card', 'red', 0],
    ]);
  });
});

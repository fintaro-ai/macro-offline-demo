import { describe, expect, it } from 'vitest';
import { brandMarkSvg } from './identity';
import { sanitizeSvg, svgParts } from './svg';

describe('sanitizeSvg', () => {
  it('drops scripts, handlers, foreign content and outside references', () => {
    const clean = sanitizeSvg(
      [
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10" onload="alert(1)">',
        '<script>alert(2)</script>',
        '<foreignObject><div>x</div></foreignObject>',
        '<a href="javascript:alert(3)"><rect width="5" height="5"/></a>',
        '<image href="https://tracker.example/pixel.png" width="1" height="1"/>',
        '<use xlink:href="https://evil.example/sprite.svg#x"/>',
        '<rect width="10" height="10" fill="url(https://evil.example/p)" style="fill: red; behavior: url(x.htc)"/>',
        '</svg>',
      ].join('')
    );
    expect(clean).not.toBeNull();
    expect(clean).not.toMatch(
      /script|onload|foreignObject|javascript|tracker|evil|behavior|<a /
    );
    expect(clean).toContain('style="fill: red"');
  });

  it('inlines class rules from design-tool exports', () => {
    const clean = sanitizeSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><style>.cls-1{fill:#192a6e}.cls-2,.cls-3{stroke:#99ceeb;stroke-width:2}body{display:none}</style></defs><path class="cls-1" d="M0 0h10v10z"/><path class="cls-3" d="M0 0l10 10"/></svg>'
    );
    expect(clean).toContain('style="fill:#192a6e"');
    expect(clean).toContain('style="stroke:#99ceeb; stroke-width:2"');
    expect(clean).not.toContain('<style');
    expect(clean).not.toContain('display:none');
  });

  it('refuses markup that is not an SVG', () => {
    expect(sanitizeSvg('<html><body>hi</body></html>')).toBeNull();
    expect(sanitizeSvg('<svg')).toBeNull();
  });
});

describe('svgParts', () => {
  it('prefixes ids and their references so copies do not collide', () => {
    const parts = svgParts(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 115" fill="none"><defs><mask id="hole"><rect width="90" height="115" fill="white"/></mask></defs><g mask="url(#hole)"><path d="M0 0h90" stroke="currentColor"/></g></svg>',
      'k1-'
    );
    expect(parts?.viewBox).toBe('0 0 90 115');
    expect(parts?.rootAttributes).toEqual({ fill: 'none' });
    expect(parts?.inner).toContain('id="k1-hole"');
    expect(parts?.inner).toContain('mask="url(#k1-hole)"');
    expect(parts?.inner).not.toContain('xmlns=');
  });

  it("leaves out the file's own title and description, wherever they are", () => {
    const parts = svgParts(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>KIRA</title><desc>Logo</desc><g><title>K</title><path d="M0 0h10"/></g></svg>',
      'k1-'
    );
    expect(parts?.inner).toContain('<path d="M0 0h10"');
    expect(parts?.inner).not.toMatch(/title|desc|KIRA|Logo/);
  });

  it('falls back to width and height without a view box', () => {
    expect(
      svgParts(
        '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="16"><rect width="32" height="16"/></svg>',
        'p'
      )?.viewBox
    ).toBe('0 0 32 16');
  });
});

describe('brandMarkSvg', () => {
  it('writes a monogram in the heading font when a kit has no mark', () => {
    const svg = brandMarkSvg({
      kitId: 'kira',
      appName: 'Kira',
      headingFamily: '"Newsreader", serif',
    });
    expect(svg).toContain('>K</text>');
    expect(svg).toContain('font-family="&#34;Newsreader&#34;, serif"');
  });

  it('nests an SVG mark so currentColor still applies', () => {
    const svg = brandMarkSvg(
      {
        kitId: 'fintaro',
        appName: 'Fintaro',
        headingFamily: 'sans-serif',
        icon: {
          svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 115" fill="none"><path d="M0 0h90" stroke="currentColor"/></svg>',
        },
      },
      { badge: true }
    );
    expect(svg).toContain('viewBox="0 0 90 115"');
    expect(svg).toContain('stroke="currentColor"');
    expect(svg).toContain('mask="url(#brand-badge-hole)"');
  });
});

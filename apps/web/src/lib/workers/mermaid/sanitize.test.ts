import { beforeAll, describe, expect, it } from 'vitest';
import { sanitizeMermaidSvg } from './sanitize';
import { installDomShim } from './shim';

beforeAll(() => installDomShim(globalThis));

const NS =
  'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"';
const clean = (body: string) => {
  const result = sanitizeMermaidSvg(`<svg ${NS} id="a">${body}</svg>`);
  expect(result.ok).toBe(true);
  return result.ok ? result.svg : '';
};

describe('sanitizeMermaidSvg', () => {
  it('removes image and foreignObject elements', () => {
    const svg = clean(
      '<image href="https://x.test/a.png"/><foreignObject><div>x</div></foreignObject><rect id="keep"/>'
    );
    expect(svg).not.toMatch(/<image|foreignObject|x\.test/i);
    expect(svg).toContain('id="keep"');
  });

  it('removes script, iframe, object and embed', () => {
    const svg = clean(
      '<script>1</script><iframe src="https://x.test"/><object data="https://x.test"/><embed src="https://x.test"/><rect id="keep"/>'
    );
    expect(svg).not.toMatch(/script|iframe|object|embed|x\.test/i);
    expect(svg).toContain('id="keep"');
  });

  it('removes every on* attribute, whatever its case', () => {
    const svg = clean(
      '<g onclick="a()" ONLOAD="b()" onmouseover="c()" id="keep"><rect onerror="d()"/></g>'
    );
    expect(svg).not.toMatch(/on(click|load|mouseover|error)/i);
    expect(svg).toContain('id="keep"');
  });

  it('keeps only href and xlink:href that point inside the picture', () => {
    const svg = clean(
      '<a xlink:href="https://x.test/"><g/></a><a href="javascript:alert(1)"/><use href="#m"/><use xlink:href="#n"/><a href=" //x.test/"/>'
    );
    expect(svg).not.toMatch(/x\.test|javascript/i);
    expect(svg).toContain('href="#m"');
    expect(svg).toContain('xlink:href="#n"');
  });

  it('resolves alternate XLink prefixes and keeps fragment links', () => {
    const svg = clean(
      '<g xmlns:ref="http://www.w3.org/1999/xlink"><use ref:href="asset.svg#mark"/><use ref:href="#mark"/></g>'
    );
    expect(svg).not.toContain('asset.svg');
    expect(svg).toContain('ref:href="#mark"');
  });

  it('removes animations that can change attributes after export', () => {
    const svg = clean(
      '<rect id="keep"><animate attributeName="opacity" to="0"/><set attributeName="fill" to="red"/></rect>'
    );
    expect(svg).not.toMatch(/<(animate|set)\b/);
    expect(svg).toContain('id="keep"');
  });

  it.each([
    String.raw`u\72 l(asset.svg)`,
    String.raw`s\000072c("asset.svg")`,
    String.raw`image\-set("asset.svg")`,
    String.raw`@\69mport "asset.svg"`,
  ])('removes CSS resource syntax from attributes and styles: %s', (value) => {
    const attribute = value.replaceAll('"', '&quot;');
    const svg = clean(
      `<style>.test { fill: ${value} }</style><rect fill="${attribute}"/><style>.keep { fill: red }</style><path marker-end="url(#arrow)"/>`
    );
    expect(svg).not.toContain('asset.svg');
    expect(svg).toContain('<style>.keep { fill: red }</style>');
    expect(svg).toContain('marker-end="url(#arrow)"');
  });

  it('parses an SVG with an undeclared XLink prefix', () => {
    const result = sanitizeMermaidSvg(
      '<svg xmlns="http://www.w3.org/2000/svg"><a xlink:href="https://x.test/"><g/></a></svg>'
    );
    expect(result.ok).toBe(true);
    expect(result.ok ? result.svg : '').not.toContain('x.test');
  });

  it('returns the text unchanged when there is nothing to remove', () => {
    const text = `<svg ${NS}><rect width="1" aria-label="@important curl("/></svg>`;
    expect(sanitizeMermaidSvg(text)).toEqual({ ok: true, svg: text });
  });

  it('refuses text that is not one SVG', () => {
    expect(sanitizeMermaidSvg('<div>not svg</div>').ok).toBe(false);
    expect(sanitizeMermaidSvg('').ok).toBe(false);
  });
});

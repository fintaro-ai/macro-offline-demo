import { describe, expect, it } from 'vitest';
import { htmlWidgetDocument, isHtmlFileType } from './html-widget';

describe('isHtmlFileType', () => {
  it('knows HTML pages by their file type', () => {
    expect(isHtmlFileType('html')).toBe(true);
    expect(isHtmlFileType('HTM')).toBe(true);
    expect(isHtmlFileType('md')).toBe(false);
    expect(isHtmlFileType(null)).toBe(false);
    expect(isHtmlFileType(undefined)).toBe(false);
  });
});

describe('htmlWidgetDocument', () => {
  const page =
    '<!doctype html><html><head><title>Umsatz</title><script>window.x=1</script></head><body><p>Hallo</p></body></html>';

  function parse(html: string) {
    return new DOMParser().parseFromString(html, 'text/html');
  }

  it('puts a strict policy first in the head, before any script', () => {
    const head = parse(htmlWidgetDocument(page)).head;
    const policy = head.firstElementChild;
    expect(policy?.tagName).toBe('META');
    expect(policy?.getAttribute('http-equiv')).toBe('Content-Security-Policy');
    const content = policy?.getAttribute('content') ?? '';
    expect(content).toContain("default-src 'none'");
    expect(content).toContain("connect-src 'none'");
    expect(content).not.toMatch(/https?:/);
    expect(head.querySelector('script')).not.toBeNull();
  });

  it('keeps the page and stays out of quirks mode', () => {
    const html = htmlWidgetDocument(page);
    expect(html.startsWith('<!doctype html>')).toBe(true);
    const parsed = parse(html);
    expect(parsed.compatMode).toBe('CSS1Compat');
    expect(parsed.body.textContent).toBe('Hallo');
    expect(parsed.title).toBe('Umsatz');
  });

  it('gives a fragment without a head the policy too', () => {
    const parsed = parse(
      htmlWidgetDocument('<h1>Nur Text</h1><script>1</script>')
    );
    expect(parsed.head.firstElementChild?.getAttribute('http-equiv')).toBe(
      'Content-Security-Policy'
    );
    expect(parsed.body.querySelector('h1')?.textContent).toBe('Nur Text');
  });

  it('cannot be undone by a policy the page brings along', () => {
    const hostile =
      '<meta http-equiv="Content-Security-Policy" content="default-src *"><p>x</p>';
    const metas = parse(htmlWidgetDocument(hostile)).head.querySelectorAll(
      'meta[http-equiv="Content-Security-Policy"]'
    );
    // The browser enforces every policy it finds: ours first, the page's after.
    expect(metas).toHaveLength(2);
    expect(metas[0]?.getAttribute('content')).toContain("default-src 'none'");
  });
});

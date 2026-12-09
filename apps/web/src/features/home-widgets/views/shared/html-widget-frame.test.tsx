import { cleanup, render } from '@solidjs/testing-library';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HtmlWidgetFrame } from './html-widget-frame';

const source = vi.hoisted(() => ({ read: vi.fn() }));

vi.mock('../../queries/html-widget-source', () => ({
  htmlWidgetSourceQueryOptions: (documentId: string) => ({
    queryKey: ['html-source', documentId],
    queryFn: () => source.read(documentId),
    retry: false,
  }),
}));

const PAGE =
  '<!doctype html><html><head><title>t</title></head><body><p>Umsatz</p></body></html>';

function mount(props: { interactive?: boolean } = {}) {
  const onLoadState = vi.fn();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = render(() => (
    <QueryClientProvider client={client}>
      <HtmlWidgetFrame
        documentId="d1"
        name="Umsatz"
        height={360}
        interactive={props.interactive ?? true}
        onLoadState={onLoadState}
      />
    </QueryClientProvider>
  ));
  return { ...view, onLoadState };
}

async function frame(container: HTMLElement) {
  return vi.waitFor(() => {
    const found = container.querySelector('iframe');
    expect(found).not.toBeNull();
    return found as HTMLIFrameElement;
  });
}

beforeEach(() => {
  source.read.mockReset();
  document.documentElement.dataset.themeLight = 'true';
});
afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.themeLight;
});

describe('HtmlWidgetFrame', () => {
  it('shows the page in a frame that can run script and nothing else', async () => {
    source.read.mockResolvedValue(PAGE);
    const { container, onLoadState } = mount();
    const iframe = await frame(container);

    // Not `allow-same-origin`: the page never reaches the app's storage or session.
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts');
    expect(iframe.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(iframe.getAttribute('title')).toBe('Dashboard Umsatz');

    const srcdoc = iframe.getAttribute('srcdoc') ?? '';
    expect(srcdoc).toContain('Content-Security-Policy');
    expect(srcdoc).toContain("connect-src 'none'");
    expect(srcdoc).toContain('Umsatz');
    expect(srcdoc.indexOf('Content-Security-Policy')).toBeLessThan(
      srcdoc.indexOf('<body')
    );
    await vi.waitFor(() => expect(onLoadState).toHaveBeenCalledWith('ready'));
  });

  it('reserves the tile height before and after the page loads', async () => {
    source.read.mockResolvedValue(PAGE);
    const { container } = mount();
    const tile = container.querySelector<HTMLElement>('[data-html-widget]');
    expect(tile?.style.height).toBe('360px');
    await frame(container);
    expect(tile?.style.height).toBe('360px');
  });

  it('follows the app scheme', async () => {
    source.read.mockResolvedValue(PAGE);
    const { container } = mount();
    const iframe = await frame(container);
    expect(iframe.style.colorScheme).toBe('light');

    document.documentElement.dataset.themeLight = 'false';
    await vi.waitFor(() => expect(iframe.style.colorScheme).toBe('dark'));
  });

  it('takes no input where the tile is a picture', async () => {
    source.read.mockResolvedValue(PAGE);
    const { container } = mount({ interactive: false });
    const iframe = await frame(container);
    // jsdom keeps `inert` as a plain property, as Solid sets it.
    expect(iframe.inert).toBe(true);
    expect(iframe.className).toContain('pointer-events-none');
  });

  it('reports a page it could not read as failed, with no frame', async () => {
    source.read.mockRejectedValue(new Error('gone'));
    const { container, onLoadState } = mount();
    await vi.waitFor(() => expect(onLoadState).toHaveBeenCalledWith('failed'));
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('shows an empty page as ready, not failed', async () => {
    source.read.mockResolvedValue('');
    const { container, onLoadState } = mount();
    await frame(container);
    expect(onLoadState).toHaveBeenCalledWith('ready');
    expect(onLoadState).not.toHaveBeenCalledWith('failed');
  });
});

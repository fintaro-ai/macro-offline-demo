import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const download = vi.hoisted(() => vi.fn());
vi.mock('@app/lib/filesystem/download', () => ({ downloadFile: download }));
vi.mock('./mermaid', () => ({ renderMermaid: vi.fn() }));

import { MermaidImage } from './MermaidPreview';

function svgUrl(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
const wide = svgUrl(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400"></svg>'
);
const tall = svgUrl(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 400"></svg>'
);

const zoomLabel = () => screen.getByRole('button', { name: 'Reset zoom' });
const picture = () => screen.getByRole('img') as HTMLImageElement;
const viewer = () => screen.getByRole('group', { name: 'Diagram viewer' });

describe('MermaidImage', () => {
  beforeEach(() => {
    download.mockReset();
    download.mockResolvedValue({ saved: true });
    // jsdom has no layout: the viewer's box is 400 x 300.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('lays the picture out at its fit size and enlarges it with the zoom buttons', async () => {
    render(() => <MermaidImage url={wide} />);
    expect(picture().style.width).toBe('400px');
    expect(picture().style.height).toBe('200px');
    expect(zoomLabel().textContent).toBe('100%');

    await fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(zoomLabel().textContent).toBe('125%');
    expect(picture().style.width).toBe('500px');
    expect(picture().style.height).toBe('250px');
    // Zoom lays the image out larger; it never scales it with a transform.
    expect(picture().style.transform).not.toContain('scale');

    await fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(zoomLabel().textContent).toBe('80%');

    await fireEvent.click(zoomLabel());
    expect(zoomLabel().textContent).toBe('100%');
  });

  it('zooms, pans and resets from the keyboard', async () => {
    render(() => <MermaidImage url={wide} />);
    viewer().focus();
    expect(document.activeElement).toBe(viewer());

    // An arrow does nothing to a diagram that is not zoomed in.
    expect(await fireEvent.keyDown(viewer(), { key: 'ArrowLeft' })).toBe(true);
    expect(picture().style.transform).toBe('translate(0px, 0px)');

    for (let i = 0; i < 3; i++) await fireEvent.keyDown(viewer(), { key: '+' });
    expect(zoomLabel().textContent).toBe('195%');

    expect(await fireEvent.keyDown(viewer(), { key: 'ArrowLeft' })).toBe(false);
    expect(picture().style.transform).toBe('translate(40px, 0px)');
    await fireEvent.keyDown(viewer(), { key: 'ArrowDown' });
    expect(picture().style.transform).toBe('translate(40px, -40px)');

    await fireEvent.keyDown(viewer(), { key: '-' });
    expect(zoomLabel().textContent).toBe('156%');

    await fireEvent.keyDown(viewer(), { key: '0' });
    expect(zoomLabel().textContent).toBe('100%');
    expect(picture().style.transform).toBe('translate(0px, 0px)');
  });

  it('leaves browser shortcuts with a modifier alone', async () => {
    render(() => <MermaidImage url={wide} />);
    await fireEvent.keyDown(viewer(), { key: '+', ctrlKey: true });
    expect(zoomLabel().textContent).toBe('100%');
  });

  it('zooms with Ctrl and the wheel', async () => {
    render(() => <MermaidImage url={wide} />);
    await fireEvent.wheel(viewer(), { deltaY: -50, ctrlKey: true });
    expect(Number.parseInt(zoomLabel().textContent ?? '', 10)).toBeGreaterThan(
      100
    );
    const plain = await fireEvent.wheel(viewer(), { deltaY: -50 });
    expect(plain).toBe(true);
  });

  it('saves the diagram as SVG through the platform save flow', async () => {
    render(() => <MermaidImage url={wide} />);
    await fireEvent.click(
      screen.getByRole('button', { name: 'Download as SVG' })
    );
    await vi.waitFor(() => expect(download).toHaveBeenCalledTimes(1));
    const [blob, name] = download.mock.calls[0] as [Blob, string];
    expect(blob.type).toBe('image/svg+xml');
    expect(name).toBe('diagram.svg');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows an error when the file cannot be made, and none for a canceled save', async () => {
    const { unmount } = render(() => (
      <MermaidImage url="data:text/html,nothing" />
    ));
    await fireEvent.click(
      screen.getByRole('button', { name: 'Download as SVG' })
    );
    expect((await screen.findByRole('alert')).textContent).toBe(
      'The diagram could not be saved.'
    );
    expect(download).not.toHaveBeenCalled();
    unmount();

    download.mockResolvedValue({ saved: false, canceled: true });
    render(() => <MermaidImage url={wide} />);
    await fireEvent.click(
      screen.getByRole('button', { name: 'Download as SVG' })
    );
    await vi.waitFor(() => expect(download).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('starts at its fit size again when the diagram changes', async () => {
    const [url, setUrl] = createSignal(wide);
    render(() => <MermaidImage url={url()} />);
    await fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(zoomLabel().textContent).toBe('125%');
    setUrl(tall);
    await vi.waitFor(() => expect(zoomLabel().textContent).toBe('100%'));
    // 100 x 400 fits the 400 x 300 box at 75 x 300.
    expect(picture().style.width).toBe('75px');
    expect(picture().style.height).toBe('300px');
  });

  it('names the picture from the diagram source', () => {
    render(() => (
      <MermaidImage url={wide} source={'graph TD\n accTitle: Release flow'} />
    ));
    expect(picture().alt).toBe('Release flow');
  });
});

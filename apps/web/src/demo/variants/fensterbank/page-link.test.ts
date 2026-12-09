/**
 * The channel between the title bars (in the frame's document) and the page:
 * DOM events on the page's frame element, so the page owns the window ops.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type FrameWindow,
  forwardSwitchKeys,
  PREVIEW_EVENT,
  readPreviewRequest,
  readSnapRequest,
  readSwitchRequest,
  requestPreview,
  requestSnap,
  SNAP_EVENT,
  SWITCH_END_EVENT,
  SWITCH_EVENT,
} from './page-link';

/** An iframe in the test page, standing in for the live frame. */
function framed(): { owner: HTMLIFrameElement; view: FrameWindow } {
  const owner = document.createElement('iframe');
  document.body.append(owner);
  const view = owner.contentWindow as FrameWindow | null;
  if (!view) throw new Error('no frame window');
  return { owner, view };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('requestSnap', () => {
  it('tells the page which window to snap where', () => {
    const { owner, view } = framed();
    const heard = vi.fn();
    owner.addEventListener(SNAP_EVENT, heard);
    expect(requestSnap(view, 'pane-1', 'tl')).toBe(true);
    expect(heard).toHaveBeenCalledOnce();
    expect(readSnapRequest(heard.mock.calls[0][0])).toEqual({
      pane: 'pane-1',
      zone: 'tl',
    });
  });

  it('bubbles to an ancestor of the frame element', () => {
    const { owner, view } = framed();
    const heard = vi.fn();
    document.body.addEventListener(SNAP_EVENT, heard);
    requestSnap(view, 'a', 'max');
    expect(heard).toHaveBeenCalledOnce();
    expect(owner.isConnected).toBe(true);
  });

  it('does nothing without a page around the window', () => {
    expect(requestSnap(window, 'a', 'left')).toBe(false);
  });
});

describe('readSnapRequest', () => {
  it('rejects a zone the kit does not snap to and a missing pane', () => {
    const event = (detail: unknown) => new CustomEvent('x', { detail });
    expect(
      readSnapRequest(event({ pane: 'a', zone: 'third' }))
    ).toBeUndefined();
    expect(readSnapRequest(event({ pane: '', zone: 'left' }))).toBeUndefined();
    expect(readSnapRequest(event(null))).toBeUndefined();
    expect(readSnapRequest(new Event('x'))).toBeUndefined();
  });
});

describe('requestPreview', () => {
  it('shows a zone and takes it away again', () => {
    const { owner, view } = framed();
    const heard = vi.fn();
    owner.addEventListener(PREVIEW_EVENT, heard);
    requestPreview(view, 'right');
    requestPreview(view, undefined);
    expect(heard).toHaveBeenCalledTimes(2);
    expect(readPreviewRequest(heard.mock.calls[0][0])).toBe('right');
    expect(readPreviewRequest(heard.mock.calls[1][0])).toBeUndefined();
  });
});

describe('forwardSwitchKeys', () => {
  it('passes Ctrl+Alt+Tab on to the page and keeps the browser from it', () => {
    const { owner, view } = framed();
    const heard = vi.fn();
    owner.addEventListener(SWITCH_EVENT, heard);
    const release = forwardSwitchKeys(view);
    const press = new view.KeyboardEvent('keydown', {
      ctrlKey: true,
      altKey: true,
      shiftKey: true,
      code: 'Tab',
      cancelable: true,
      bubbles: true,
    });
    view.document.body.dispatchEvent(press);
    expect(heard).toHaveBeenCalledOnce();
    expect(readSwitchRequest(heard.mock.calls[0][0])).toEqual({ back: true });
    expect(press.defaultPrevented).toBe(true);
    release();
  });

  it('ignores a held key and other keys', () => {
    const { owner, view } = framed();
    const heard = vi.fn();
    owner.addEventListener(SWITCH_EVENT, heard);
    const release = forwardSwitchKeys(view);
    for (const init of [
      { ctrlKey: true, altKey: true, code: 'Tab', repeat: true },
      { altKey: true, code: 'Tab' },
      { ctrlKey: true, code: 'Tab' },
    ])
      view.document.body.dispatchEvent(
        new view.KeyboardEvent('keydown', { ...init, bubbles: true })
      );
    expect(heard).not.toHaveBeenCalled();
    release();
  });

  it('tells the page when Alt is let go in the frame', () => {
    const { owner, view } = framed();
    const heard = vi.fn();
    owner.addEventListener(SWITCH_END_EVENT, heard);
    const release = forwardSwitchKeys(view);
    view.document.body.dispatchEvent(
      new view.KeyboardEvent('keyup', { code: 'AltLeft', bubbles: true })
    );
    view.document.body.dispatchEvent(
      new view.KeyboardEvent('keyup', { code: 'KeyA', bubbles: true })
    );
    expect(heard).toHaveBeenCalledOnce();
    release();
  });

  it('shares one listener between title bars and takes it down with the last', () => {
    const { owner, view } = framed();
    const heard = vi.fn();
    owner.addEventListener(SWITCH_EVENT, heard);
    const first = forwardSwitchKeys(view);
    const second = forwardSwitchKeys(view);
    const press = () =>
      view.document.body.dispatchEvent(
        new view.KeyboardEvent('keydown', {
          ctrlKey: true,
          altKey: true,
          code: 'Tab',
          bubbles: true,
        })
      );
    press();
    expect(heard).toHaveBeenCalledTimes(1);
    first();
    first();
    press();
    expect(heard).toHaveBeenCalledTimes(2);
    second();
    press();
    expect(heard).toHaveBeenCalledTimes(2);
  });
});

/**
 * The stage's pane bars follow their tabs: a swap, a split replaced by
 * another and an undo relabel the bars in place, without remounting them.
 */
import { t } from '@app/lib/i18n';
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StageBars } from './pane-frame';
import { tabMeta } from './tabs';

afterEach(cleanup);

function renderBars(primary: string, secondary?: string) {
  const [front, setFront] = createSignal(primary);
  const [beside, setBeside] = createSignal<string | undefined>(secondary);
  render(() => (
    <StageBars
      primary={front()}
      secondary={beside()}
      routeOf={(id) => (id === 'mail' ? '/app/email' : undefined)}
      candidatesOf={(id) => (id === 'mail' ? ['board', 'notes'] : [])}
      focusedPane="a"
      focus={false}
      onSplit={vi.fn()}
      onCloseSplit={vi.fn()}
      onToggleFocus={vi.fn()}
      onFocusPane={vi.fn()}
    />
  ));
  return { setFront, setBeside };
}

const barOf = (area: 'a' | 'b') => {
  const bar = document.querySelector(`[data-wt-pane-bar="${area}"]`);
  if (!(bar instanceof HTMLElement)) throw new Error(`no bar ${area}`);
  return bar;
};

describe('StageBars', () => {
  it('relabels both bars in place when the tabs swap', () => {
    const { setFront, setBeside } = renderBars('mail', 'board');
    const [a, b] = [barOf('a'), barOf('b')];
    expect(b.textContent).toContain(tabMeta('board').label());

    setFront('board');
    setBeside('mail');

    expect(barOf('a')).toBe(a);
    expect(barOf('b')).toBe(b);
    expect(b.textContent).toContain(tabMeta('mail').label());
    expect(b.querySelector('[data-wt-route]')?.textContent).toBe('/app/email');
    expect(b.querySelector('.wt-tag')?.getAttribute('data-kind')).toBe('live');
    expect(a.textContent).toContain(tabMeta('board').label());
    expect(a.querySelector('[data-wt-route]')).toBeNull();
  });

  it('follows a split replaced by another', () => {
    const { setBeside } = renderBars('mail', 'board');
    setBeside('notes');
    expect(barOf('b').textContent).toContain(tabMeta('notes').label());
    setBeside(undefined);
    expect(document.querySelector('[data-wt-pane-bar="b"]')).toBeNull();
  });

  it('keeps an open split menu while the bar stays on its tab', () => {
    const { setFront } = renderBars('mail');
    fireEvent.click(
      screen.getByRole('button', { name: t('demoVariants.wtSplitOpen') })
    );
    expect(screen.getByRole('menu')).toBeTruthy();
    setFront('mail');
    expect(screen.getByRole('menu')).toBeTruthy();
  });
});

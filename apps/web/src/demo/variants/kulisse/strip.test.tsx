/**
 * The strip, driven as a person would: click to swap, Shift-click to pair or
 * separate, the card's buttons, a middle click, the hover label and a drag.
 */
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routeHint, Strip, type StripProps } from './strip';

afterEach(cleanup);

const CARDS: StripProps['cards'] = [
  {
    key: 'p2',
    members: [{ pane: 'p2', id: 'mail', title: 'Mail', href: '/mail/inbox/x' }],
  },
  {
    key: 'p3~p4',
    members: [
      { pane: 'p3', id: 'tasks', title: 'Tasks', href: '/tasks' },
      { pane: 'p4', id: 'home', title: 'Home', href: '/home' },
    ],
  },
];

function renderStrip(patch: Partial<StripProps> = {}) {
  const handlers = {
    onSwap: vi.fn(),
    onPair: vi.fn(),
    onSplit: vi.fn(),
    onClose: vi.fn(),
    onDragStart: vi.fn(),
    onDragEnd: vi.fn(),
    onTip: vi.fn(),
  };
  const view = render(() => (
    <Strip
      cards={CARDS}
      nav={undefined}
      canPair={true}
      {...handlers}
      {...patch}
    />
  ));
  const card = (key: string) =>
    view.container.querySelector<HTMLElement>(
      `[data-kit-card="${key}"]`
    ) as HTMLElement;
  const main = (key: string) =>
    card(key).querySelector('.ku-card-main') as HTMLElement;
  return { ...handlers, card, main, container: view.container };
}

describe('Kulisse strip', () => {
  it('draws a card per waiting group, a pair as one grouped card', () => {
    const { card } = renderStrip();
    expect(card('p2').hasAttribute('data-pair')).toBe(false);
    expect(card('p3~p4').hasAttribute('data-pair')).toBe(true);
    expect(card('p3~p4').getAttribute('data-panes')).toBe('p3 p4');
    expect(card('p3~p4').querySelectorAll('.ku-card-title')).toHaveLength(2);
    expect(card('p2').querySelector('.ku-card-hint')?.textContent).toBe(
      '/mail/inbox'
    );
  });

  it('swaps on a click and pairs or separates on Shift-click', () => {
    const { main, onSwap, onPair, onSplit } = renderStrip();
    fireEvent.click(main('p2'));
    expect(onSwap).toHaveBeenCalledWith('p2', expect.any(HTMLElement));
    fireEvent.click(main('p2'), { shiftKey: true });
    expect(onPair).toHaveBeenCalledWith('p2');
    fireEvent.click(main('p3~p4'), { shiftKey: true });
    expect(onSplit).toHaveBeenCalledWith('p3~p4');
  });

  it('swaps on Shift-click where two windows do not fit', () => {
    const { main, onSwap, onPair } = renderStrip({ canPair: false });
    fireEvent.click(main('p2'), { shiftKey: true });
    expect(onSwap).toHaveBeenCalledOnce();
    expect(onPair).not.toHaveBeenCalled();
  });

  it('closes a card’s windows on a middle click or its close button', () => {
    const { card, main, onClose } = renderStrip();
    fireEvent(
      main('p3~p4'),
      new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true })
    );
    expect(onClose).toHaveBeenLastCalledWith(['p3', 'p4']);
    const buttons = card('p2').querySelectorAll<HTMLElement>('.ku-card-act');
    fireEvent.click(buttons[buttons.length - 1] as HTMLElement);
    expect(onClose).toHaveBeenLastCalledWith(['p2']);
  });

  it('has a pair button on a single card and a separate button on a pair', () => {
    const { card, onPair, onSplit } = renderStrip();
    fireEvent.click(card('p2').querySelector('.ku-card-act') as HTMLElement);
    expect(onPair).toHaveBeenCalledWith('p2');
    fireEvent.click(card('p3~p4').querySelector('.ku-card-act') as HTMLElement);
    expect(onSplit).toHaveBeenCalledWith('p3~p4');
  });

  it('names a card in full on hover and focus, and starts a drag', () => {
    const { card, main, onTip, onDragStart, onDragEnd } = renderStrip();
    fireEvent.pointerEnter(card('p3~p4'));
    expect(onTip).toHaveBeenLastCalledWith(
      expect.objectContaining({ side: 'right', hint: '/tasks + /home' })
    );
    fireEvent.pointerLeave(card('p3~p4'));
    expect(onTip).toHaveBeenLastCalledWith(undefined);
    fireEvent.focus(main('p2'));
    expect(onTip).toHaveBeenLastCalledWith(
      expect.objectContaining({ text: 'Email' })
    );
    fireEvent.dragStart(card('p2'));
    expect(onDragStart).toHaveBeenCalledWith('p2');
    fireEvent.dragEnd(card('p2'));
    expect(onDragEnd).toHaveBeenCalledOnce();
  });
});

describe('routeHint', () => {
  it('keeps the first two segments and drops the query', () => {
    expect(routeHint('/mail/inbox/abc?x=1')).toBe('/mail/inbox');
    expect(routeHint('/tasks')).toBe('/tasks');
    expect(routeHint('/')).toBe('/');
  });
});

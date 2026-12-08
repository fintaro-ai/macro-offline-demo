/**
 * The window desktop's page parts, driven as a person would: the empty
 * desktop's starts, a kit view's panel and its close button, and the strip
 * Alt+` steps through.
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CycleStrip, DeskEmpty, DeskNative, DeskPoster } from './desk';
import { tabMeta } from './tabs';

afterEach(cleanup);

describe('DeskEmpty', () => {
  it('greets and runs a start on click', () => {
    const run = vi.fn();
    render(() => (
      <DeskEmpty
        assistant={<span data-testid="assistant" />}
        starts={[
          {
            id: 'mail',
            meta: tabMeta('mail'),
            label: () => 'Open Mail',
            run,
          },
          {
            id: 'calendar',
            meta: tabMeta('calendar'),
            label: () => 'Open Calendar',
            run: vi.fn(),
          },
        ]}
      />
    ));
    expect(screen.getByRole('region', { name: 'Empty desktop' })).toBeTruthy();
    expect(screen.getByTestId('assistant')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open Mail' }));
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe('DeskNative', () => {
  it('shows a kit view under its name and closes it', () => {
    const onClose = vi.fn();
    render(() => (
      <DeskNative meta={tabMeta('board')} onClose={onClose}>
        <p>Board content</p>
      </DeskNative>
    ));
    const panel = screen.getByRole('region', { name: 'Task board' });
    expect(panel.textContent).toContain('Board content');
    fireEvent.click(screen.getByRole('button', { name: 'Close window' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('DeskPoster', () => {
  it('stands on the desk until the frame shows', () => {
    render(() => <DeskPoster shown={false} name="Mail" />);
    const poster = document.querySelector('.wt-desk-poster') as HTMLElement;
    expect(poster.style.opacity).toBe('1');
    expect(poster.getAttribute('aria-hidden')).toBeNull();
  });
});

describe('CycleStrip', () => {
  it('lists the windows and marks the one reached', () => {
    render(() => (
      <CycleStrip
        index={1}
        items={[
          { pane: 'a', title: 'Inbox', meta: tabMeta('mail') },
          { pane: 'b', title: 'Week', meta: tabMeta('calendar') },
          { pane: 'c', title: 'Untitled' },
        ]}
      />
    ));
    const options = screen.getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Inbox',
      'Week',
      'Untitled',
    ]);
    expect(options[1]?.getAttribute('aria-selected')).toBe('true');
    expect(options[0]?.getAttribute('aria-selected')).toBe('false');
  });
});

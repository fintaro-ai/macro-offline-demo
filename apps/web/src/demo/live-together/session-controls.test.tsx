import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./notices', () => ({
  notices: {
    connected: vi.fn(),
    note: vi.fn(),
    ended: vi.fn(),
    linkError: vi.fn(),
  },
}));
vi.mock('@core/mobile/isMobile', () => ({ isMobile: () => false }));
vi.mock('@core/mobile/isTouchDevice', () => ({ isTouchDevice: () => false }));

import { liveOverFake } from './fake-live';
import { LiveSessionControls } from './session-controls';

afterEach(cleanup);

describe('Live together session controls', () => {
  it('sends a note with Enter and shows it', async () => {
    const { live, emit, sent } = await liveOverFake();
    emit({ state: 'connected', role: 'a', route: 'host', network: 'wlan' });
    render(() => <LiveSessionControls live={live} />);
    expect(screen.getByText('Live with Device B')).toBeTruthy();
    expect(screen.getByText('through the host on Wi-Fi')).toBeTruthy();
    const field = screen.getByLabelText<HTMLTextAreaElement>(
      'Short note to Device B'
    );
    fireEvent.input(field, { target: { value: 'Oben rechts' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(sent).toEqual([{ type: 'note', text: 'Oben rechts' }]);
    expect(screen.getByText('Oben rechts')).toBeTruthy();
    expect(field.value).toBe('');
  });

  it('shows the counter only from 500 characters', async () => {
    const { live, emit } = await liveOverFake();
    emit({ state: 'connected', role: 'a', route: 'host', network: 'wlan' });
    render(() => <LiveSessionControls live={live} />);
    const field = screen.getByLabelText<HTMLTextAreaElement>(
      'Short note to Device B'
    );
    expect(screen.queryByText(/\/ 600/)).toBeNull();
    fireEvent.input(field, { target: { value: 'x'.repeat(499) } });
    expect(screen.queryByText(/\/ 600/)).toBeNull();
    fireEvent.input(field, { target: { value: 'x'.repeat(500) } });
    expect(screen.getByText('500 / 600')).toBeTruthy();
  });

  it('turns the pointer on and ends the session', async () => {
    const { live, emit, api, sent } = await liveOverFake();
    emit({ state: 'connected', role: 'b', route: 'direct', network: 'direct' });
    render(() => <LiveSessionControls live={live} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Share pointer' }));
    expect(live.state.pointerOn).toBe(true);
    fireEvent.click(screen.getByRole('switch', { name: 'Share pointer' }));
    expect(sent).toEqual([{ type: 'clear' }]);
    fireEvent.click(screen.getByRole('button', { name: 'End session' }));
    expect(api.close).toHaveBeenCalled();
  });

  it('answers Reply in its own note field, and the demo controls copy does not', async () => {
    const { live, emit } = await liveOverFake();
    emit({ state: 'connected', role: 'a', route: 'host', network: 'wlan' });
    render(() => (
      <>
        <LiveSessionControls live={live} />
        <LiveSessionControls live={live} ownsNoteFocus />
      </>
    ));
    live.openControls(true);
    const [, owned] = screen.getAllByLabelText<HTMLTextAreaElement>(
      'Short note to Device B'
    );
    expect(document.activeElement).toBe(owned);
    expect(live.state.noteFocus).toBe(false);
  });
});

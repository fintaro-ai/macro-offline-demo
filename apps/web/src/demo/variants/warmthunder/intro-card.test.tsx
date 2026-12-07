/**
 * The introduction's caption card, driven by clicks: Next and Skip on the
 * way, Start and the other space on the last card.
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IntroCard } from './intro-card';

afterEach(cleanup);

function renderCard(index: number, total: number) {
  const handlers = { onNext: vi.fn(), onSkip: vi.fn(), onOtherSpace: vi.fn() };
  const steps = [
    { kind: 'calm' as const },
    { kind: 'window' as const, id: 'board' },
    { kind: 'spaces' as const },
  ];
  render(() => (
    <IntroCard
      step={steps[index]!}
      index={index}
      total={total}
      space="backend"
      {...handlers}
    />
  ));
  return handlers;
}

describe('IntroCard', () => {
  it('names the window in front and moves on or skips', () => {
    const handlers = renderCard(1, 3);
    expect(screen.getByRole('heading', { name: 'Task board' })).toBeTruthy();
    expect(screen.getByText('2 of 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(handlers.onNext).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(handlers.onSkip).toHaveBeenCalledTimes(1);
  });

  it('ends with Start or a switch to the other space', () => {
    const handlers = renderCard(2, 3);
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'See Macro live' }));
    expect(handlers.onOtherSpace).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(handlers.onNext).toHaveBeenCalledTimes(1);
  });
});

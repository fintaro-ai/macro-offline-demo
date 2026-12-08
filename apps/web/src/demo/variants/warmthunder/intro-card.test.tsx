/**
 * The introduction's caption card, driven by clicks: Next and Skip on the
 * way, Start and the split on the last card; on the window desktop the
 * window steps and Keep these windows / Start empty.
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IntroStep } from './intro';
import { IntroCard } from './intro-card';
import { tabMeta } from './tabs';

afterEach(cleanup);

const STEPS: IntroStep[] = [
  { kind: 'calm' },
  { kind: 'native', id: 'board' },
  { kind: 'split' },
];

function renderCard(index: number) {
  const handlers = { onNext: vi.fn(), onSkip: vi.fn(), onShowSplit: vi.fn() };
  render(() => (
    <IntroCard
      step={STEPS[index]!}
      index={index}
      total={STEPS.length}
      {...handlers}
    />
  ));
  return handlers;
}

describe('IntroCard', () => {
  it('names the tab in front and moves on or skips', () => {
    const handlers = renderCard(1);
    expect(screen.getByRole('heading', { name: 'Task board' })).toBeTruthy();
    expect(screen.getByText('MACRO DATA')).toBeTruthy();
    expect(screen.getByText('2 of 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(handlers.onNext).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(handlers.onSkip).toHaveBeenCalledTimes(1);
  });

  it('ends with Start or the split', () => {
    const handlers = renderCard(2);
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Show split/ }));
    expect(handlers.onShowSplit).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(handlers.onNext).toHaveBeenCalledTimes(1);
  });

  it('captions the window desktop and ends on keep or start empty', () => {
    const handlers = {
      onNext: vi.fn(),
      onSkip: vi.fn(),
      onShowSplit: vi.fn(),
      onStartEmpty: vi.fn(),
    };
    const [step, setStep] = createSignal<IntroStep>({
      kind: 'beside',
      id: 'calendar',
      with: 'mail',
    });
    const [index, setIndex] = createSignal(3);
    render(() => (
      <IntroCard step={step()} index={index()} total={7} desk {...handlers} />
    ));
    expect(screen.getByRole('heading', { name: / beside / }).textContent).toBe(
      `${tabMeta('calendar').label()} beside ${tabMeta('mail').label()}`
    );
    setStep({ kind: 'overview' });
    setIndex(5);
    expect(screen.getByText('ALL WINDOWS')).toBeTruthy();
    setStep({ kind: 'done' });
    setIndex(6);
    expect(screen.queryByRole('button', { name: /Show split/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start empty' }));
    expect(handlers.onStartEmpty).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Keep these windows' }));
    expect(handlers.onNext).toHaveBeenCalledTimes(1);
  });
});

/**
 * The desktop's assistant, driven by clicks and keys: the chip names the
 * house AI with its AI label, the card offers the process and closes on
 * Escape.
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { createSignal, Show } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KIRA_PERSONA } from '../../agent/persona/persona';
import { AssistantCard, AssistantChip } from './assistant';
import { PROCESS_STEPS, type WtProcessStep } from './process';

afterEach(cleanup);

function renderAssistant() {
  const onStep = vi.fn<(step: WtProcessStep) => void>();
  const [open, setOpen] = createSignal(false);
  render(() => (
    <>
      <AssistantChip
        persona={KIRA_PERSONA}
        open={open()}
        onToggle={() => setOpen((value) => !value)}
      />
      <Show when={open()}>
        <AssistantCard
          persona={KIRA_PERSONA}
          steps={PROCESS_STEPS}
          onStep={onStep}
          onClose={() => setOpen(false)}
        />
      </Show>
    </>
  ));
  return { onStep, open };
}

describe('the assistant', () => {
  it('shows the house AI by name, always labelled an AI', () => {
    renderAssistant();
    const chip = screen.getByRole('button', { name: /Kira · AI/ });
    expect(chip.textContent).toContain('Kira');
    expect(chip.textContent).toContain('AI');
    expect(chip.getAttribute('aria-expanded')).toBe('false');
  });

  it('opens the process and hands the chosen step over', () => {
    const { onStep } = renderAssistant();
    fireEvent.click(screen.getByRole('button', { name: /Kira · AI/ }));

    const card = screen.getByRole('dialog', { name: 'Kira · AI' });
    expect(card.textContent).toContain('I am Kira, the AI of this workspace');
    fireEvent.click(screen.getByRole('button', { name: /Send the contract/ }));
    expect(onStep).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'contract', route: '/contracts' })
    );
  });

  it('closes on Escape and on its close button', () => {
    const { open } = renderAssistant();
    const chip = screen.getByRole('button', { name: /Kira · AI/ });
    fireEvent.click(chip);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(open()).toBe(false);

    fireEvent.click(chip);
    fireEvent.click(
      screen.getByRole('button', { name: 'Close the assistant' })
    );
    expect(open()).toBe(false);
  });
});

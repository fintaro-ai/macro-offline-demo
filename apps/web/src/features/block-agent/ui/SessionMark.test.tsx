import { KIRA_PERSONA, MACRO_PERSONA } from '@app/demo/agent/persona/persona';
import { cleanup, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionMark } from './SessionMark';

const demo = vi.hoisted(() => ({
  on: true,
  persona: undefined as { id: string } | undefined,
}));
vi.mock('@app/demo/mode', () => ({
  get DEMO_MODE() {
    return demo.on;
  },
}));
vi.mock('@app/demo/agent/persona/current', () => ({
  bootHousePersona: () => demo.persona,
}));

/** The maker whose logo a session on this model shows. */
function maker(): string | null | undefined {
  const { container } = render(() => <SessionMark model="claude-opus-5" />);
  expect(container.querySelector('svg')).not.toBeNull();
  return container
    .querySelector('[data-ai-provider]')
    ?.getAttribute('data-ai-provider');
}

afterEach(cleanup);

describe('the mark before a session title', () => {
  it('is no maker logo where Kira answers', () => {
    demo.on = true;
    demo.persona = KIRA_PERSONA;
    expect(maker()).toBeUndefined();
  });

  it.each([
    ['another demo world', true, MACRO_PERSONA],
    ['the product', false, KIRA_PERSONA],
  ])('is the logo of the model maker in %s', (_where, on, persona) => {
    demo.on = on;
    demo.persona = persona;
    expect(maker()).toBe('anthropic');
  });
});

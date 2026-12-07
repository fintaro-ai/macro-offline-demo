import { afterEach, describe, expect, it, vi } from 'vitest';

const mode = vi.hoisted(() => ({ DEMO_MODE: false }));
vi.mock('@app/demo/mode', () => mode);

import { externalViewLabel } from './view-label';

describe('externalViewLabel', () => {
  afterEach(() => {
    mode.DEMO_MODE = false;
  });

  it('keeps Macro’s name outside the demo', () => {
    expect(externalViewLabel()).toBe('External');
  });

  it('names the view Messengers in the demo', async () => {
    mode.DEMO_MODE = true;
    vi.resetModules();
    const { externalViewLabel: demoLabel } = await import('./view-label');
    expect(demoLabel()).toBe('Messengers');
  });
});

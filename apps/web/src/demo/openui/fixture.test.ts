import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  loadOpenUIRuntime,
  validateOpenUISource,
} from '../../features/openui/runtime/load-runtime';
import { demoOpenUISource } from './fixture';
import { mountDemoOpenUI } from './preview';

beforeAll(async () => {
  // The cold SDK import can take several seconds under the VM's WASI toolchain.
  expect((await loadOpenUIRuntime()).isOk()).toBe(true);
}, 30_000);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('OpenUI demo dashboard', () => {
  it.each(['de', 'en'] as const)(
    'validates the %s fixture with the Macro SDK catalog',
    async (locale) => {
      expect(await validateOpenUISource(demoOpenUISource(locale))).toEqual({
        valid: true,
      });
    }
  );

  it('renders the synthetic projects and handles note edits and reviews locally', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const host = document.createElement('div');
    document.body.append(host);
    const user = userEvent.setup();
    const preview = mountDemoOpenUI(host, 'de');
    try {
      await act(async () => {
        await preview.ready;
      });
      expect(host.dataset.openuiStatus).toBe('ready');
      expect(host.textContent).toContain('Kundenportal');
      const input = host.querySelector('input');
      const review = Array.from(host.querySelectorAll('button')).find(
        (button) => button.textContent === 'Prüfung bestätigen'
      );
      if (!input || !review) throw new Error('OpenUI controls missing');
      await act(async () => {
        await user.type(input, 'Prüfnotiz');
        await user.click(review);
      });
      expect(host.textContent).toContain('Prüfnotiz');
      expect(host.textContent).toContain('Prüfung bestätigt');
    } finally {
      await act(async () => {
        preview.dispose();
      });
      host.remove();
    }
  });
});

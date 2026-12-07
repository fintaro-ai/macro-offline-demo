import { fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import type { JSX } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProviderFetch } from '../backend/anthropic';
import { setBackendChoice } from '../backend/choice';
import { liveAgentKeyStored, storeLiveAgentKey } from '../backend/key';
import { AgentBackendSection } from './backend-section';

const fetchModelProvider = vi.fn<ProviderFetch>();

vi.mock('../../runtime/network', () => ({
  fetchModelProvider: (url: string, init: RequestInit) =>
    fetchModelProvider(url, init),
}));

// The app's controls pull in the icon set, which the demo project cannot
// load; plain stand-ins keep the buttons and text this test reads.
type Plain = { children?: JSX.Element };
const { Pass, Empty } = vi.hoisted(() => ({
  Pass: (props: Plain) => props.children,
  Empty: () => null,
}));
vi.mock('@ui', () => ({
  Button: (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type="button" disabled={props.disabled} onClick={props.onClick}>
      {props.children}
    </button>
  ),
  ApiKeyInput: Empty,
  RadioGroup: Object.assign(Pass, {
    Item: Pass,
    ItemControl: Empty,
    ItemLabel: Pass,
    ItemDescription: Pass,
  }),
  Select: Object.assign(Empty, {
    Item: Empty,
    ItemLabel: Empty,
    ItemIndicator: Empty,
    Trigger: Empty,
    Value: Empty,
    Icon: Empty,
    Content: Empty,
    Listbox: Empty,
  }),
}));

const KEY = 'sk-ant-api03-DemoKeyForTests_0123456789abcdef';

/** A request that stays open until its signal aborts it. */
function hangUntilAborted(_url: string, init: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    init.signal?.addEventListener('abort', () =>
      reject(new DOMException('aborted', 'AbortError'))
    );
  });
}

beforeEach(() => {
  localStorage.clear();
  fetchModelProvider.mockReset();
  setBackendChoice({ backend: 'anthropic' });
  storeLiveAgentKey(KEY);
});
afterEach(() => {
  setBackendChoice({ backend: 'scripted' });
  localStorage.clear();
});

describe('the Claude key controls', () => {
  it('shows no error for a key removed while it was being tested', async () => {
    fetchModelProvider.mockImplementation(hangUntilAborted);
    render(() => <AgentBackendSection />);

    fireEvent.click(screen.getByRole('button', { name: 'Test key' }));
    expect(await screen.findByText('Testing the key…')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Remove key' }));
    await waitFor(() =>
      expect(screen.queryByText('Testing the key…')).toBeNull()
    );
    // Let the aborted check finish answering.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(liveAgentKeyStored()).toBe(false);
    expect(screen.queryByText('The model took too long.')).toBeNull();
    expect(document.querySelector('[data-demo-agent-key-note]')).toBeNull();
  });
});

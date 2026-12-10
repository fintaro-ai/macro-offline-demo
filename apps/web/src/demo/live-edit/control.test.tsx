import { fireEvent, render } from '@solidjs/testing-library';
import { For, type JSX } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionSnapshot } from './session';

const { startLiveScene, stopLiveScene, state, setState, tools } = vi.hoisted(
  () => ({
    startLiveScene: vi.fn(async () => 'started'),
    stopLiveScene: vi.fn(),
    state: { current: undefined as unknown },
    setState: { current: undefined as unknown },
    tools: { on: true },
  })
);

vi.mock('./live', async () => {
  const { createSignal: signal } = await import('solid-js');
  const [read, write] = signal<SessionSnapshot>({
    runId: 0,
    status: 'idle',
    agents: [],
    speed: 1,
  });
  state.current = read;
  setState.current = write;
  return { liveEditState: () => read(), startLiveScene, stopLiveScene };
});
vi.mock('../tools', () => ({
  get DEMO_TOOLS() {
    return tools.on;
  },
}));
vi.mock('@app/features/settings/primitives', () => ({
  SettingsRow: (props: {
    label: JSX.Element;
    description: JSX.Element;
    children: JSX.Element;
  }) => (
    <div>
      {props.label}
      {props.description}
      {props.children}
    </div>
  ),
}));
vi.mock('@ui', () => ({
  Button: (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type="button" {...props} />
  ),
  Tabs: (props: {
    options: readonly { value: string; label: string }[];
    value: string;
    onChange(value: string): void;
  }) => (
    <div data-tabs>
      <For each={props.options}>
        {(option) => (
          <button
            type="button"
            data-tab={option.value}
            aria-pressed={option.value === props.value}
            onClick={() => props.onChange(option.value)}
          >
            {option.label}
          </button>
        )}
      </For>
    </div>
  ),
}));

import { LiveEditSection } from './control';
import './scenes/markdown/markdown-single.scene';
import { registerLiveScene } from './registry';
import { resetLiveEditRequest } from './request';
import type { LiveScene } from './types';

const TWO_AGENTS: LiveScene = {
  id: 'control-test',
  kind: 'sheet',
  titleKey: 'demoLiveEdit.title',
  descriptionKey: 'demoLiveEdit.hint',
  agents: [
    { id: 'a', name: 'Anna', color: 'blue', role: 'analyst' },
    { id: 'b', name: 'Ben', color: 'green', role: 'editor' },
    { id: 'c', name: 'Cem', color: 'orange', role: 'coder' },
  ],
  timelines: [{ agent: 'a', steps: [] }],
  file: {
    id: 'x',
    fileType: 'xlsx',
    name: { de: 'x', en: 'x' },
    created: true,
    route: () => '/x',
  },
  parallel: true,
  minAgents: 2,
};

const removers: (() => void)[] = [];

afterEach(() => {
  for (const remove of removers.splice(0)) remove();
  tools.on = true;
  resetLiveEditRequest();
  vi.clearAllMocks();
});

describe('LiveEditSection', () => {
  it('lists the registered scenes, each with a Start', () => {
    const { container } = render(() => <LiveEditSection />);
    expect(
      container.querySelector('[data-demo-live-start="markdown-single"]')
    ).not.toBeNull();
  });

  it('starts a scene with the chosen number of agents', () => {
    removers.push(registerLiveScene(TWO_AGENTS));
    const { container } = render(() => <LiveEditSection />);
    const choices = container.querySelectorAll('[data-tab]');
    expect([...choices].map((each) => each.getAttribute('data-tab'))).toEqual([
      '2',
      '3',
    ]);
    fireEvent.click(container.querySelector('[data-tab="2"]')!);
    fireEvent.click(
      container.querySelector('[data-demo-live-start="control-test"]')!
    );
    expect(startLiveScene).toHaveBeenCalledWith('control-test', { agents: 2 });
    expect(
      container.querySelector('[data-demo-live-scene-mode]')?.textContent
    ).toContain('2');
  });

  it('offers Stop for the scene that plays, and stops it', () => {
    const { container } = render(() => <LiveEditSection />);
    (setState.current as (value: SessionSnapshot) => void)({
      runId: 1,
      status: 'running',
      sceneId: 'markdown-single',
      agents: [],
      speed: 1,
    });
    expect(
      container.querySelector('[data-demo-live-start="markdown-single"]')
    ).toBeNull();
    fireEvent.click(
      container.querySelector('[data-demo-live-stop-scene="markdown-single"]')!
    );
    expect(stopLiveScene).toHaveBeenCalledOnce();
  });

  it('shows nothing without the demo tools, unless the page was opened with a live link', async () => {
    tools.on = false;
    const hidden = render(() => <LiveEditSection />);
    expect(
      hidden.container.querySelector('[data-demo-live-edit-section]')
    ).toBeNull();
    hidden.unmount();

    const { applyLiveEditBootParam } = await import('./request');
    history.replaceState(null, '', '/?demo-live=markdown-single');
    applyLiveEditBootParam();
    const linked = render(() => <LiveEditSection />);
    expect(
      linked.container.querySelector('[data-demo-live-edit-section]')
    ).not.toBeNull();
    history.replaceState(null, '', '/');
  });
});

import { cleanup, render } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const shell = vi.hoisted(() => ({
  visible: true,
  requests: [] as string[],
}));

vi.mock('../../ui/visibility', () => ({
  demoShellVisible: () => shell.visible,
  requestDemoShell: (surface: string) => shell.requests.push(surface),
}));

const { DemoEntry, demoEntryShown, openDemoGallery } = await import(
  './demo-entry'
);

describe('DemoEntry', () => {
  beforeEach(() => {
    shell.visible = true;
    shell.requests = [];
  });
  afterEach(cleanup);

  it('is a visible, labelled button that opens the demo gallery', () => {
    const { container } = render(() => <DemoEntry class="x-demo" />);
    const button = container.querySelector<HTMLButtonElement>(
      '[data-kit-demo-entry]'
    );
    expect(button?.classList.contains('x-demo')).toBe(true);
    expect(button?.textContent).toContain('Demo');
    expect(button?.getAttribute('aria-label')).toBeTruthy();
    button?.click();
    expect(shell.requests).toEqual(['panel']);
  });

  it('keeps the glyph and drops the text when compact', () => {
    const { container } = render(() => <DemoEntry compact />);
    expect(container.querySelector('[data-kit-demo-glyph]')).not.toBeNull();
    expect(container.querySelector('[data-kit-demo-label]')).toBeNull();
    expect(
      container
        .querySelector('[data-kit-demo-entry]')
        ?.getAttribute('aria-label')
    ).toBeTruthy();
  });

  it('draws nothing where the demo controls are not on', () => {
    shell.visible = false;
    const { container } = render(() => <DemoEntry />);
    expect(container.querySelector('[data-kit-demo-entry]')).toBeNull();
    expect(demoEntryShown()).toBe(false);
  });

  it('answers Alt+Shift+D from a frame as a toggle of the controls', () => {
    openDemoGallery();
    expect(shell.requests).toEqual(['panel-toggle']);
  });
});

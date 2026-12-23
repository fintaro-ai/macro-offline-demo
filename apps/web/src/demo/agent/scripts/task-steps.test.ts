import { afterEach, describe, expect, it, vi } from 'vitest';
import { DemoStore } from '../../store/store';
import type { CallContext } from '../core/script';
import { findTarget } from '../runtime/targets';
import { closeTaskPreview, createTaskSteps } from './task-steps';

const title = 'Review the estimate';

function screen(touch: boolean): CallContext {
  const store = new DemoStore('en');
  return {
    touch,
    store,
    locale: 'en',
    language: 'en',
    t: (key) => key,
    worldT: (key) => key,
    text: (choice) => choice.en,
    brands: { activeId: 'kit', kits: [] },
    now: () => new Date(),
    route: () => '/tasks',
    perform: vi.fn(async () => {}),
    animate: async () => {},
    unmark: () => {},
    find: findTarget,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe.each([false, true])('task review (touch: %s)', (touch) => {
  it('refuses to type over a draft even with a blank title', () => {
    const context = screen(touch);
    const steps = createTaskSteps(context, { title });
    const guard = steps.find((step) => step.kind === 'assert');
    if (!guard?.check) throw new Error('missing draft guard');
    expect(steps.indexOf(guard)).toBeLessThan(
      steps.findIndex((step) => step.kind === 'type')
    );
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(10, 10, 90, 20)
    );
    document.elementsFromPoint = () => [];
    document.body.innerHTML =
      '<div role="dialog" aria-label="New task"><div role="textbox" aria-label="Title"></div></div>';
    const dialog = document.body.firstElementChild;
    const field = dialog?.firstElementChild;
    if (!field) throw new Error('missing title');
    expect(guard.check(context)).toBe(true);
    field.textContent = 'My draft';
    expect(guard.check(context)).toBe(false);
    field.textContent = '';
    const button = document.createElement('button');
    button.textContent = touch ? 'Clear' : 'Clear Draft';
    field.after(button);
    expect(guard.check(context)).toBe(false);
  });

  it('hands off the draft without submitting or waiting for success', () => {
    const context = screen(touch);
    const steps = createTaskSteps(context, { title });
    const typing = steps.findIndex((step) => step.kind === 'type');
    expect(steps[typing]).not.toMatchObject({ clear: true });
    expect(steps.slice(typing + 1)).toMatchObject([
      { kind: 'moveTo', target: { role: 'button', name: 'create.taskCreate' } },
    ]);
    expect(closeTaskPreview(context)).toMatchObject([
      { kind: 'press', key: 'Escape' },
      { kind: 'waitFor', gone: { role: 'dialog' } },
    ]);
  });
});

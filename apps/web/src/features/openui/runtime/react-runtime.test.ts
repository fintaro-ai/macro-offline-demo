import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOpenUIController } from './controller';

const INTERACTIVE_SOURCE = [
  'root = Stack([Input("note", "Note", "text", null, $note), TextContent($note), Button("Reset", @Reset($note))])',
  '$note = ""',
].join('\n');

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('official OpenUI React island', () => {
  it('hydrates, edits, preserves input across theme changes, and resets locally', async () => {
    const target = document.createElement('div');
    target.id = 'openui-test-state';
    document.body.appendChild(target);
    const controller = createOpenUIController(target);
    const changed = vi.fn();
    const user = userEvent.setup();
    try {
      await act(async () => {
        await controller.update({
          source: INTERACTIVE_SOURCE,
          identityKey: 'account-a:document-a:revision-a',
          mode: 'light',
          initialState: { $note: 'saved' },
          onStateChange: changed,
        });
      });
      const input = target.querySelector('input');
      if (!input) throw new Error('The official Input did not mount.');
      expect(input.value).toBe('saved');
      await act(async () => {
        await user.clear(input);
        await user.type(input, 'draft');
      });
      expect(input.value).toBe('draft');
      expect(changed).toHaveBeenCalledWith(expect.objectContaining({
        $note: 'draft',
      }));

      await act(async () => {
        await controller.update({
          source: INTERACTIVE_SOURCE,
          identityKey: 'account-a:document-a:revision-a',
          mode: 'dark',
          initialState: { $note: 'parent replacement' },
          onStateChange: changed,
        });
      });
      expect(target.querySelector('input')).toBe(input);
      expect(input.value).toBe('draft');
      const reset = target.querySelector('button');
      if (!reset) throw new Error('The official Button did not mount.');
      await act(async () => {
        await user.click(reset);
      });
      expect(input.value).toBe('');

      await act(async () => {
        await controller.update({
          source: INTERACTIVE_SOURCE,
          identityKey: 'account-b:document-a:revision-a',
          mode: 'light',
          initialState: { $note: 'other account' },
        });
      });
      expect(target.querySelector('input')?.value).toBe('other account');
      expect(target.querySelector('input')).not.toBe(input);
    } finally {
      await act(async () => {
        controller.dispose();
      });
      expect(target.childElementCount).toBe(0);
      target.remove();
    }
  });

  it('keeps duplicate field names and labels inside their own renderer', async () => {
    const source = 'root = Stack([Form("local", Buttons([]), [FormControl("Note", Input("note", "Note")), FormControl("Details", TextArea("details", "Details")), FormControl("Choice", Select("choice", [SelectItem("a", "A"), SelectItem("b", "B")], "Choose"))])])';
    const first = document.createElement('div');
    const second = document.createElement('div');
    first.id = 'openui-first-form';
    second.id = 'openui-second-form';
    document.body.append(first, second);
    const firstController = createOpenUIController(first);
    const secondController = createOpenUIController(second);
    const changed = vi.fn();
    const status = vi.fn();
    const user = userEvent.setup();
    try {
      await act(async () => {
        await firstController.update({
          source,
          identityKey: 'account-a:document-a:revision-a',
          mode: 'light',
        });
        await secondController.update({
          source,
          identityKey: 'account-a:document-b:revision-a',
          mode: 'dark',
          onStateChange: changed,
          onStatusChange: status,
        });
      });
      const ids = new Set<string>();
      for (const host of [first, second]) {
        const labels = [...host.querySelectorAll('label')];
        expect(labels).toHaveLength(3);
        for (const label of labels) {
          expect(label.htmlFor).not.toBe('');
          expect(ids.has(label.htmlFor)).toBe(false);
          ids.add(label.htmlFor);
          const control = document.getElementById(label.htmlFor);
          expect(control).not.toBeNull();
          expect(host.contains(control)).toBe(true);
        }
      }
      const label = second.querySelector('label');
      const input = second.querySelector('input');
      if (!label || !input) throw new Error('Expected the second form input.');
      await act(async () => {
        await user.click(label);
        await user.type(input, 'second form');
      });
      expect(document.activeElement).toBe(input);
      expect(first.querySelector('input')?.value).toBe('');
      expect(input.value).toBe('second form');
      expect(changed).toHaveBeenCalledWith(expect.objectContaining({
        local: { note: { value: 'second form' } },
      }));
      expect(status).toHaveBeenLastCalledWith({ kind: 'ready' });
      expect(
        second.querySelector('[role="combobox"]')?.id
      ).not.toBe(first.querySelector('[role="combobox"]')?.id);
    } finally {
      await act(async () => {
        firstController.dispose();
        secondController.dispose();
      });
      first.remove();
      second.remove();
    }
  });

  it('keeps Select portal theming and removes the portal on disposal', async () => {
    const target = document.createElement('div');
    target.id = 'openui-test-select';
    document.body.appendChild(target);
    const controller = createOpenUIController(target);
    const user = userEvent.setup();
    // jsdom has no layout scrolling; leave the real Select/Portal behavior intact.
    const scrollDescriptor = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'scrollIntoView'
    );
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: () => undefined,
    });
    try {
      await act(async () => {
        await controller.update({
          source: 'root = Stack([FormControl("Choice", Select("choice", [SelectItem("a", "A"), SelectItem("b", "B")], "Choose"))])',
          identityKey: 'account-a:document-select:revision-a',
          mode: 'dark',
        });
      });
      const trigger = target.querySelector('[role="combobox"]');
      if (!(trigger instanceof HTMLElement)) {
        throw new Error('The official Select trigger did not mount.');
      }
      await act(async () => {
        trigger.focus();
        await user.keyboard('{Enter}');
      });
      const listbox = document.body.querySelector('[role="listbox"]');
      expect(listbox).not.toBeNull();
      expect(target.contains(listbox)).toBe(false);
      expect(
        [...(listbox?.classList ?? [])].some((name) =>
          name.startsWith('openui-theme-portal-')
        )
      ).toBe(true);
      await act(async () => {
        controller.dispose();
      });
      expect(document.body.querySelector('[role="listbox"]')).toBeNull();
    } finally {
      await act(async () => {
        controller.dispose();
      });
      if (scrollDescriptor) {
        Object.defineProperty(
          HTMLElement.prototype,
          'scrollIntoView',
          scrollDescriptor
        );
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
      }
      target.remove();
    }
  });

  it('renders Markdown and HTML literally without a link, image, or request', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const text = '<img src="https://example.invalid/pixel"> [link](https://example.invalid)';
    const source = 'root = Stack([TextContent(' + JSON.stringify(text) + ')])';
    const target = document.createElement('div');
    target.id = 'openui-test-plaintext';
    document.body.appendChild(target);
    const controller = createOpenUIController(target);
    try {
      await act(async () => {
        await controller.update({
          source,
          identityKey: 'account-a:document-b:revision-a',
          mode: 'dark',
        });
      });
      expect(target.textContent).toBe(text);
      expect(target.querySelector('a, img, iframe, script')).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(
        Reflect.get(globalThis, Symbol.for('openui.devtools.autoMount'))
      ).toBe(true);
      const themeStyles = [...document.head.querySelectorAll(
        'style[data-openui-theme]'
      )].filter((element) => element.textContent?.includes('#' + target.id));
      expect(themeStyles).toHaveLength(1);
      await act(async () => {
        controller.dispose();
      });
      expect(themeStyles[0]?.isConnected).toBe(false);
    } finally {
      await act(async () => {
        controller.dispose();
      });
      target.remove();
    }
  });
});

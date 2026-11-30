import { afterEach, describe, expect, it } from 'vitest';
import { setBrandTextSwap } from './text-swap';

function flushObserver(): Promise<void> {
  return new Promise((resolve) => queueMicrotask(resolve));
}

afterEach(() => {
  setBrandTextSwap(undefined);
  document.body.innerHTML = '';
});

describe('setBrandTextSwap', () => {
  it('renames the product in text and labels, then gives the text back', async () => {
    document.body.innerHTML =
      '<p>Make Macro your home base</p><button aria-label="Open Macro">x</button><span>MacroDB macro.com</span>';
    setBrandTextSwap('Kira');
    expect(document.body.textContent).toContain('Make Kira your home base');
    expect(document.querySelector('button')?.getAttribute('aria-label')).toBe(
      'Open Kira'
    );
    expect(document.body.textContent).toContain('MacroDB macro.com');

    setBrandTextSwap(undefined);
    expect(document.body.textContent).toContain('Make Macro your home base');
    expect(document.querySelector('button')?.getAttribute('aria-label')).toBe(
      'Open Macro'
    );
  });

  it('follows text the app renders later', async () => {
    setBrandTextSwap('Fintaro');
    const added = document.createElement('div');
    added.textContent = 'Welcome to Macro';
    document.body.append(added);
    await flushObserver();
    expect(added.textContent).toBe('Welcome to Fintaro');

    const text = added.firstChild as Text;
    text.data = 'Macro is ready';
    await flushObserver();
    expect(added.textContent).toBe('Fintaro is ready');
  });

  it('leaves editors and kept text alone', async () => {
    document.body.innerHTML =
      '<div contenteditable="true">Macro notes</div><span data-brand-keep>Original Macro</span><code>Macro</code>';
    setBrandTextSwap('Kira');
    expect(document.body.textContent).toBe('Macro notesOriginal MacroMacro');
  });

  it('moves from one brand name to the next', () => {
    document.body.innerHTML = '<p>Restart Macro</p>';
    setBrandTextSwap('Kira');
    setBrandTextSwap('Fintaro');
    expect(document.body.textContent).toBe('Restart Fintaro');
  });
});

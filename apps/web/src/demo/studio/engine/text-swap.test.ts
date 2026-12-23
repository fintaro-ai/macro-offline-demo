import { afterEach, describe, expect, it } from 'vitest';
import { brandText, setAppliedIdentity } from './identity';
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

  it('names the house AI on the AI surfaces and the product elsewhere', () => {
    document.body.innerHTML =
      '<button>Ask Macro</button><p>Macro fragen</p><p>@Macro</p><p>Macro AI</p><p>Macro-KI</p><p>Make Macro your home base</p><span>MacroDB</span>';
    setBrandTextSwap('Kira Secure Suite', 'Kira');
    expect(document.body.textContent).toBe(
      'Ask KiraKira fragen@KiraKira AIKira-KIMake Kira Secure Suite your home baseMacroDB'
    );
  });

  it('names the house AI in translated text as well, where it is the one at work', () => {
    setAppliedIdentity({
      kitId: 'kira',
      appName: 'Kira Secure Suite',
      aiName: 'Kira',
      headingFamily: 'Inter',
    });
    expect(brandText('Macro fragen')).toBe('Kira fragen');
    expect(brandText('Was soll Macro ändern?')).toBe('Was soll Kira ändern?');
    expect(brandText('How should Macro change it?')).toBe(
      'How should Kira change it?'
    );
    expect(brandText('Restart Macro')).toBe('Restart Kira Secure Suite');
    setAppliedIdentity(undefined);
    expect(brandText('Macro fragen')).toBe('Macro fragen');
  });

  it('keeps the product name on the AI surfaces without a house AI', () => {
    document.body.innerHTML = '<p>Ask Macro</p><p>Macro fragen</p>';
    setBrandTextSwap('Fintaro Workspace');
    expect(document.body.textContent).toBe(
      'Ask Fintaro WorkspaceFintaro Workspace fragen'
    );
  });

  it('changes the AI name with the brand and gives both names back', () => {
    document.body.innerHTML = '<p>Ask Macro</p><p>Macro</p>';
    setBrandTextSwap('Kira Secure Suite', 'Kira');
    setBrandTextSwap('Fintaro Workspace', 'Fintaro');
    expect(document.body.textContent).toBe('Ask FintaroFintaro Workspace');
    setBrandTextSwap(undefined, 'Fintaro');
    expect(document.body.textContent).toBe('Ask MacroMacro');
  });

  it('moves from one brand name to the next', () => {
    document.body.innerHTML = '<p>Restart Macro</p>';
    setBrandTextSwap('Kira');
    setBrandTextSwap('Fintaro');
    expect(document.body.textContent).toBe('Restart Fintaro');
  });
});

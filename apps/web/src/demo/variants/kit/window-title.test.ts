import { interfaceLanguageReady, setInterfaceLanguage } from '@app/lib/i18n';
import { afterEach, describe, expect, it } from 'vitest';
import { localWindowTitle } from './window-title';

describe('localWindowTitle', () => {
  afterEach(() => setInterfaceLanguage('en'));

  it('names a root window in the interface language, and leaves other titles', async () => {
    setInterfaceLanguage('de');
    await interfaceLanguageReady(5000);
    expect(localWindowTitle('Tasks')).toBe('Aufgaben');
    expect(localWindowTitle('Email')).toBe('E-Mail');
    expect(localWindowTitle('Calendar')).toBe('Kalender');
    // Macro's Chat root is called "Channels" whatever the language.
    expect(localWindowTitle('Channels')).toBe('Chat');
    expect(localWindowTitle('Quarterly plan')).toBe('Quarterly plan');
    // Idempotent: a title already in the language stays.
    expect(localWindowTitle(localWindowTitle('Tasks'))).toBe('Aufgaben');
    setInterfaceLanguage('en');
    expect(localWindowTitle('Tasks')).toBe('Tasks');
  });
});

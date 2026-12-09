import { interfaceLanguageReady, setInterfaceLanguage } from '@app/lib/i18n';
import { afterEach, describe, expect, it } from 'vitest';
import { localWindowTitle } from './window-title';

describe('title bar names', () => {
  afterEach(() => setInterfaceLanguage('en'));

  it('names a root window in the interface language, and leaves other titles', async () => {
    setInterfaceLanguage('de');
    await interfaceLanguageReady(5000);
    expect(localWindowTitle('Tasks')).toBe('Aufgaben');
    expect(localWindowTitle('Home')).toBe('Start');
    expect(localWindowTitle('Email')).toBe('E-Mail');
    expect(localWindowTitle('Channels')).toBe('Chat');
    expect(localWindowTitle('Quarterly plan')).toBe('Quarterly plan');
    expect(localWindowTitle('toString')).toBe('toString');
    setInterfaceLanguage('en');
    expect(localWindowTitle('Tasks')).toBe('Tasks');
    expect(localWindowTitle('Channels')).toBe('Chat');
  });
});

import { describe, expect, it } from 'vitest';
import type { CommandWorld } from '../core/catalogue';
import { matchCommand } from '../core/matcher';
import { AGENT_COMMANDS } from './index';
import { TEST_PHRASES } from './test-phrases';

const NOW = new Date(2026, 11, 2, 10, 30);

const WORLD: CommandWorld = {
  areas: [
    { id: 'calendar', label: 'Kalender', names: ['kalender*', 'calendar*'] },
    { id: 'mail', label: 'E-Mail', names: ['e mail*', 'mail*', 'postfach*'] },
  ],
  people: [],
  brands: [],
  locales: [
    { id: 'de', label: 'Deutsch', names: ['deutsch', 'german'] },
    { id: 'en', label: 'English', names: ['englisch', 'english'] },
  ],
  chapters: [
    {
      id: 'tastatur',
      label: 'Tastenkürzel',
      names: ['tastenkuerzel', 'shortcut*', 'keyboard'],
    },
  ],
};

function match(request: string) {
  const result = matchCommand(
    request,
    AGENT_COMMANDS,
    WORLD,
    NOW,
    TEST_PHRASES
  );
  return result.kind === 'match' ? result.command.id : result.kind;
}

describe('the keyboard requests', () => {
  it.each([
    'Tastenkürzel zeigen',
    'Zeig mir die Tastenkürzel',
    'Zeig mir die wichtigsten Shortcuts',
    'Welche Tastenkombinationen gibt es?',
    'Show keyboard shortcuts',
    'Show me the hotkeys',
    'Explain the keyboard shortcuts',
  ])('show the shortcuts for "%s"', (request) => {
    expect(match(request)).toBe('show-shortcuts');
  });

  it.each([
    'Shortcuts üben',
    'Tastenkürzel üben',
    'Ich will die Tastenkürzel lernen',
    'Practice keyboard shortcuts',
    'Practise shortcuts',
    'Quiz me on the hotkeys',
    'Learn the shortcuts',
  ])('practise them for "%s"', (request) => {
    expect(match(request)).toBe('practice-shortcuts');
  });
});

describe('what the keyboard requests leave alone', () => {
  it.each([
    ['Zeig mir den Kalender', 'show-area'],
    ['Show me the mail', 'show-area'],
    ['Wechsle die Sprache zu Englisch', 'switch-language'],
    ['Wer bist du?', 'fintaro-introduce'],
    ['Starte die Tour', 'start-chapter'],
  ])('"%s" stays %s', (request, id) => {
    expect(match(request)).toBe(id);
  });

  it('offers practice only where there is a keyboard', () => {
    const show = AGENT_COMMANDS.find((c) => c.id === 'show-shortcuts');
    const practice = AGENT_COMMANDS.find((c) => c.id === 'practice-shortcuts');
    expect(show?.touch).toBe(true);
    expect(practice?.touch).toBe(false);
  });
});

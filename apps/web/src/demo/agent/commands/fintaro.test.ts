import { describe, expect, it } from 'vitest';
import type { CommandWorld } from '../core/catalogue';
import { matchCommand } from '../core/matcher';
import { AGENT_COMMANDS } from './index';
import { TEST_PHRASES } from './test-phrases';

const NOW = new Date(2026, 11, 2, 10, 30);

const WORLD: CommandWorld = {
  areas: [
    {
      id: 'mail',
      label: 'E-Mail',
      names: ['e mail*', 'mail*', 'inbox', 'postfach*'],
    },
    { id: 'calendar', label: 'Kalender', names: ['kalender*', 'calendar*'] },
  ],
  people: [],
  brands: [],
  locales: [
    { id: 'de', label: 'Deutsch', names: ['deutsch', 'german'] },
    { id: 'en', label: 'English', names: ['englisch', 'english'] },
  ],
  chapters: [],
  fintaroLessons: [
    {
      id: 'lesson-a',
      label: 'Angebot schreiben',
      names: ['Angebot schreiben'],
    },
  ],
};

function match(request: string, world: CommandWorld = WORLD) {
  const result = matchCommand(
    request,
    AGENT_COMMANDS,
    world,
    NOW,
    TEST_PHRASES
  );
  return result.kind === 'match'
    ? { id: result.command.id, params: result.params }
    : { id: result.kind, params: {} };
}

describe('the requests of the persona', () => {
  it.each([
    'Wer bist du?',
    'Wer sind Sie?',
    'Stell dich vor',
    'Who are you?',
    'Introduce yourself',
  ])('introduces itself for "%s"', (request) => {
    expect(match(request).id).toBe('fintaro-introduce');
  });

  it.each([
    'Wie bringe ich Fintaro etwas bei?',
    'Ich möchte den Praktikanten anlernen',
    'How do I train Fintaro?',
    'Teach the intern a task',
  ])('explains the training for "%s"', (request) => {
    expect(match(request).id).toBe('fintaro-train');
  });

  it.each([
    'Fintaro, wiederholen Sie das nochmal',
    'Fintaro, repeat what I showed you',
  ])('repeats the newest lesson for "%s"', (request) => {
    expect(match(request).id).toBe('fintaro-replay-lesson');
  });

  it('repeats a lesson by its name', () => {
    expect(match('Fintaro, wiederhole Angebot schreiben')).toEqual({
      id: 'fintaro-replay-lesson',
      params: { lesson: 'lesson-a' },
    });
  });

  it.each([
    ['Fintaro, schreibe ein Angebot', 'fintaro-offer'],
    ['Fintaro, write an offer', 'fintaro-offer'],
    ['Fintaro, sortiere das Postfach', 'fintaro-inbox'],
    ['Fintaro, tidy my inbox', 'fintaro-inbox'],
    ['Fintaro, buche einen Termin', 'fintaro-booking'],
    ['Fintaro, book a meeting', 'fintaro-booking'],
  ])('plays a training chapter for "%s"', (request, id) => {
    expect(match(request).id).toBe(id);
  });

  // Under the Kira kits the house AI is Kira: requests name her the same way.
  it.each([
    ['Wie bringe ich Kira etwas bei?', 'fintaro-train'],
    ['How do I train Kira?', 'fintaro-train'],
    ['Kira, wiederholen Sie das nochmal', 'fintaro-replay-lesson'],
    ['Kira, schreibe ein Angebot', 'fintaro-offer'],
    ['Kira, write an offer', 'fintaro-offer'],
    ['Kira, sortieren Sie mein Postfach', 'fintaro-inbox'],
    ['Kira, book a meeting', 'fintaro-booking'],
    ['Ich möchte die KI in Ausbildung anlernen', 'fintaro-train'],
  ])('answers to Kira for "%s"', (request, id) => {
    expect(match(request).id).toBe(id);
  });
});

describe('what the persona leaves to the basic commands', () => {
  it.each([
    ['Zeig mir den Kalender', 'show-area'],
    ['Open the inbox', 'show-area'],
    ['Wechsle zu Englisch', 'switch-language'],
  ])('keeps "%s" for %s', (request, id) => {
    expect(match(request).id).toBe(id);
  });

  it('does not take a plain request for an offer or a meeting', () => {
    for (const request of ['Zeig mir das Angebot', 'Book a table']) {
      expect(match(request).id.startsWith('fintaro-')).toBe(false);
    }
  });
});

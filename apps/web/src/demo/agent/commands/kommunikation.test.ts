import { describe, expect, it } from 'vitest';
import type { CommandWorld } from '../core/catalogue';
import { matchCommand } from '../core/matcher';
import { AGENT_COMMANDS } from './index';
import { TEST_PHRASES } from './test-phrases';

/** Wednesday, 2 December 2026. */
const NOW = new Date(2026, 11, 2, 10, 30);

/** What requests can name, as the agent fills it from the demo world. */
const WORLD: CommandWorld = {
  areas: [
    { id: 'mail', label: 'E-Mail', names: ['e mail*', 'mail*', 'inbox'] },
    { id: 'calendar', label: 'Kalender', names: ['kalender', 'calendar'] },
    { id: 'channels', label: 'Kanäle', names: ['kanaele', 'channels'] },
    { id: 'tasks', label: 'Aufgaben', names: ['aufgaben', 'tasks'] },
  ],
  people: [
    { id: 'macro|sophie', label: 'Sophie', names: ['Sophie Wagner', 'Sophie'] },
  ],
  brands: [],
  locales: [],
  chapters: [],
  mailCompanies: [
    {
      id: 'donautal',
      label: 'Donautal Logistik AG',
      names: ['Donautal Logistik AG', 'donautal'],
    },
    {
      id: 'feldkirch',
      label: 'Stadtwerke Feldkirch',
      names: ['Stadtwerke Feldkirch', 'feldkirch'],
    },
  ],
  chatChannels: [
    { id: 'ch-vertrieb', label: '#vertrieb', names: ['vertrieb'] },
    { id: 'ch-sales', label: '#sales', names: ['sales'] },
    { id: 'ch-produkt', label: '#produkt', names: ['produkt'] },
  ],
  aiDocuments: [
    {
      id: 'doc-minutes',
      label: 'Protokoll Jour fixe (Montag)',
      names: [
        'Protokoll Jour fixe (Montag)',
        'Protokoll Jour fixe',
        'protokoll*',
        'minutes',
        'jour fixe',
      ],
    },
    { id: 'doc-okr', label: 'Q1-2027-OKRs', names: ['Q1-2027-OKRs'] },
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
  return result.kind === 'match'
    ? { id: result.command.id, params: result.params }
    : { id: result.kind, params: {} };
}

describe('the requests of the group "kommunikation"', () => {
  it.each([
    ['Antworte auf die Mail von Donautal', 'donautal'],
    ['Beantworte die E-Mail von Stadtwerke Feldkirch', 'feldkirch'],
    ['Reply to the email from Donautal', 'donautal'],
    ['Respond to the mail from Feldkirch', 'feldkirch'],
  ])('replies to a mail for "%s"', (request, company) => {
    expect(match(request)).toEqual({
      id: 'reply-to-mail',
      params: { company },
    });
  });

  it('takes the text of the reply after a colon', () => {
    expect(
      match('Antworte auf die Mail von Donautal: Wir melden uns umgehend')
    ).toEqual({
      id: 'reply-to-mail',
      params: { company: 'donautal', text: 'Wir melden uns umgehend' },
    });
  });

  it.each([
    [
      'Schreibe in den Kanal vertrieb: Angebot ist raus',
      'ch-vertrieb',
      'Angebot ist raus',
    ],
    ['Post in channel sales: offer is out', 'ch-sales', 'offer is out'],
    [
      'Sende eine Nachricht an den Kanal produkt: Release steht',
      'ch-produkt',
      'Release steht',
    ],
  ])('posts in a channel for "%s"', (request, channel, text) => {
    expect(match(request)).toEqual({
      id: 'post-in-channel',
      params: { channel, text },
    });
  });

  it.each([
    [
      'Lege einen Termin mit Donautal für nächste Woche an',
      { guest: 'donautal', date: '2026-12-09' },
    ],
    [
      'Create an event with Donautal next week',
      { guest: 'donautal', date: '2026-12-09' },
    ],
    [
      'Plane eine Besprechung mit Stadtwerke Feldkirch am Freitag',
      { guest: 'feldkirch', date: '2026-12-04' },
    ],
    ['Create an event', {}],
  ])('creates an event for "%s"', (request, params) => {
    expect(match(request)).toEqual({ id: 'create-event', params });
  });

  it.each([
    [
      'Lass die KI das Jour-fixe-Protokoll zusammenfassen',
      { document: 'doc-minutes' },
    ],
    [
      'Frag den KI-Assistenten nach dem Protokoll: Wer macht was?',
      { document: 'doc-minutes', question: 'Wer macht was?' },
    ],
    [
      'Ask the AI to summarise the Jour fixe minutes',
      { document: 'doc-minutes' },
    ],
  ])('asks the assistant for "%s"', (request, params) => {
    expect(match(request)).toEqual({ id: 'ask-ai', params });
  });

  it('leaves the neighbouring commands alone', () => {
    expect(
      match(
        'Lege eine Aufgabe für Sophie an: Angebot nachfassen, fällig Freitag'
      ).id
    ).toBe('create-task');
    expect(match('Zeig mir den Kalender').id).toBe('show-area');
    expect(match('Zeig mir die Kanäle').id).toBe('show-area');
  });
});

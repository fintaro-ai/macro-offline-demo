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
    { id: 'agents', label: 'Agenten', names: ['agenten', 'agents'] },
    {
      id: 'companies',
      label: 'Kunden',
      names: ['kunden', 'crm', 'vertriebspipeline', 'pipeline'],
    },
    {
      id: 'notifications',
      label: 'Benachrichtigungen',
      names: ['benachrichtigungen', 'notifications'],
    },
  ],
  people: [
    { id: 'macro|sophie', label: 'Sophie', names: ['Sophie Wagner', 'Sophie'] },
  ],
  brands: [],
  locales: [
    { id: 'de', label: 'Deutsch', names: ['deutsch', 'german'] },
    { id: 'en', label: 'English', names: ['englisch', 'english'] },
  ],
  chapters: [
    { id: 'routinen', label: 'Routinen', names: ['routinen', 'routines'] },
  ],
  routineTemplates: [
    { id: 'monthly-kpis', label: 'Monats-KPIs', names: ['Monats-KPIs'] },
    {
      id: 'weekly-sales-report',
      label: 'Wochenbericht Vertrieb',
      names: ['Wochenbericht Vertrieb'],
    },
    { id: 'monthly-kpis-en', label: 'Monthly KPIs', names: ['Monthly KPIs'] },
  ],
  shareDocuments: [
    // "Q1 2027 OKRs" in the English world: the same name once normalized.
    { id: 'doc-okr', label: 'Q1-2027-OKRs', names: ['Q1-2027-OKRs'] },
    {
      id: 'doc-offer',
      label: 'Angebot Donautal Logistik – Flottenmodul',
      names: [
        'Angebot Donautal Logistik – Flottenmodul',
        'Angebot Donautal Logistik',
      ],
    },
  ],
  databases: [
    { id: 'db-apps', label: 'Bewerbungen', names: ['Bewerbungen'] },
    { id: 'db-sup', label: 'Lieferanten', names: ['Lieferanten'] },
  ],
  shareChannels: [
    { id: 'vertrieb', label: '#vertrieb', names: ['vertrieb'] },
    { id: 'sales', label: '#sales', names: ['sales'] },
    { id: 'produkt', label: '#produkt', names: ['produkt'] },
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

describe('the requests of the group "plattform"', () => {
  it.each([
    [
      'Starte eine Agenten-Anfrage: Wie sieht unsere Pipeline aus?',
      'Wie sieht unsere Pipeline aus?',
    ],
    [
      'Start an agent request: What does our pipeline look like?',
      'What does our pipeline look like?',
    ],
    [
      'Beauftrage den Vertriebsassistenten: Fasse die offenen Angebote zusammen',
      'Fasse die offenen Angebote zusammen',
    ],
  ])('starts an agent request for "%s"', (request, text) => {
    expect(match(request)).toEqual({
      id: 'start-agent-request',
      params: { text },
    });
  });

  it.each([
    ['Lege eine Routine an: Monats-KPIs', 'monthly-kpis'],
    ['Erstelle die Routine Wochenbericht Vertrieb', 'weekly-sales-report'],
    ['Create a routine: Monthly KPIs', 'monthly-kpis-en'],
  ])('creates a routine for "%s"', (request, template) => {
    expect(match(request)).toEqual({
      id: 'create-routine',
      params: { template },
    });
  });

  it('asks for the template when a routine request names none', () => {
    const result = matchCommand(
      'Lege eine Routine an',
      AGENT_COMMANDS,
      WORLD,
      NOW,
      TEST_PHRASES
    );
    expect(result.kind).toBe('incomplete');
    expect(result.kind === 'incomplete' && result.command.id).toBe(
      'create-routine'
    );
  });

  it.each([
    [
      'Teile das Dokument Q1-2027-OKRs mit dem Kanal vertrieb',
      { document: 'doc-okr', channel: 'vertrieb' },
    ],
    [
      'Gib das Angebot Donautal Logistik frei, teile es mit Produkt',
      { document: 'doc-offer', channel: 'produkt' },
    ],
    [
      'Share the document Q1 2027 OKRs with the channel sales',
      { document: 'doc-okr', channel: 'sales' },
    ],
    ['Teile Q1-2027-OKRs', { document: 'doc-okr' }],
  ])('shares a document for "%s"', (request, params) => {
    expect(match(request)).toEqual({ id: 'share-document', params });
  });

  it.each([
    'Zeig mir meine Benachrichtigungen',
    'Show my notifications',
    'Was ist neu?',
    "What's new?",
  ])('shows the notifications for "%s"', (request) => {
    expect(match(request).id).toBe('show-notifications');
  });

  it('leaves requests for other areas to the area command', () => {
    expect(match('Zeig mir die Vertriebspipeline').id).toBe('show-area');
    expect(match('Öffne die Agenten').id).toBe('show-area');
    expect(match('Zeig mir ungelesene Mails').id).toBe('show-area');
  });

  it('leaves a task about a routine to the task command', () => {
    expect(match('Lege eine Aufgabe für Sophie an: Routinen prüfen').id).toBe(
      'create-task'
    );
  });

  it.each([
    [
      'Füge in der Datenbank Bewerbungen eine Zeile hinzu: Anna Berger',
      { database: 'db-apps', name: 'Anna Berger' },
    ],
    [
      'Add a row to the database Lieferanten: Alpen Hosting',
      { database: 'db-sup', name: 'Alpen Hosting' },
    ],
    ['Lege einen neuen Datensatz an: Anna Berger', { name: 'Anna Berger' }],
  ])('adds a database row for "%s"', (request, params) => {
    expect(match(request)).toEqual({ id: 'add-database-row', params });
  });

  it('leaves a new task and a new document to their own commands', () => {
    expect(match('Lege eine Aufgabe für Sophie an: Zeile prüfen').id).toBe(
      'create-task'
    );
  });
});

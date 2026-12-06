import { describe, expect, it } from 'vitest';
import type { CommandWorld } from '../core/catalogue';
import { matchCommand } from '../core/matcher';
import { AGENT_COMMANDS } from './index';
import { TEST_PHRASES } from './test-phrases';

/** Wednesday, 2 December 2026. */
const NOW = new Date(2026, 11, 2, 10, 30);

const WORLD: CommandWorld = {
  areas: [
    {
      id: 'documents',
      label: 'Dokumente',
      names: ['dokumente', 'documents', 'drive'],
    },
    {
      id: 'companies',
      label: 'Kunden',
      names: ['kunden', 'crm', 'vertriebspipeline', 'pipeline'],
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
    { id: 'dokumente', label: 'Dokumente', names: ['dokument*', 'documents'] },
  ],
  workDocuments: [
    {
      id: 'doc-price',
      label: 'Preisliste 2027',
      names: ['Preisliste 2027', 'Preisliste'],
    },
    {
      id: 'doc-backlog',
      label: 'Ideen-Backlog 2027',
      names: ['Ideen-Backlog 2027'],
    },
    {
      id: 'doc-price-en',
      label: 'Price list 2027',
      names: ['Price list 2027'],
    },
  ],
  dealCompanies: [
    {
      id: 'donautal',
      label: 'Donautal Logistik AG',
      names: ['Donautal Logistik AG', 'Donautal Logistik', 'Donautal'],
    },
    {
      id: 'kaltenbach',
      label: 'Kaltenbach Gastro GmbH',
      names: ['Kaltenbach Gastro GmbH', 'Kaltenbach Gastro', 'Kaltenbach'],
    },
  ],
  dealStages: [
    {
      id: 'qualified',
      label: 'Qualifiziert',
      names: ['qualifiziert*', 'qualified'],
    },
    { id: 'proposal', label: 'Angebot', names: ['angebot*', 'proposal'] },
    {
      id: 'negotiation',
      label: 'Verhandlung',
      names: ['verhandlung*', 'negotiation'],
    },
    {
      id: 'won',
      label: 'Gewonnen',
      names: ['gewonnen', 'gewinn*', 'won', 'win'],
    },
  ],
  themes: [
    {
      id: 'dark',
      label: 'dunkel',
      names: ['dunkel*', 'dunkl*', 'dark', 'nacht*', 'night'],
    },
    { id: 'light', label: 'hell', names: ['hell*', 'light', 'tag', 'day'] },
    {
      id: 'system',
      label: 'System',
      names: ['system', 'automatisch*', 'auto', 'automatic'],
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
  return result.kind === 'match'
    ? { id: result.command.id, params: result.params }
    : { id: result.kind, params: {} };
}

describe('the requests of the group "arbeit"', () => {
  it.each([
    ['Öffne das Dokument Preisliste 2027', 'doc-price'],
    ['Zeig mir das Dokument Ideen-Backlog 2027', 'doc-backlog'],
    ['Open the document Price list 2027', 'doc-price-en'],
  ])('opens a document for "%s"', (request, document) => {
    expect(match(request)).toEqual({
      id: 'open-document',
      params: { document },
    });
  });

  it.each([
    ['Schiebe den Deal Donautal auf Verhandlung', 'donautal', 'negotiation'],
    ['Setze den Deal von Kaltenbach auf Gewonnen', 'kaltenbach', 'won'],
    ['Move the deal Donautal to Negotiation', 'donautal', 'negotiation'],
    ['Move the Kaltenbach deal to proposal', 'kaltenbach', 'proposal'],
  ])('moves a deal for "%s"', (request, company, stage) => {
    expect(match(request)).toEqual({
      id: 'move-deal',
      params: { company, stage },
    });
  });

  it('moves a deal on when no stage is named', () => {
    expect(match('Schiebe den Deal Donautal weiter')).toEqual({
      id: 'move-deal',
      params: { company: 'donautal' },
    });
  });

  it.each([
    ['Suche nach Preisliste', 'Preisliste'],
    ['Search for price list', 'price list'],
    ['Suche: Vertrag Donautal', 'Vertrag Donautal'],
  ])('searches for "%s"', (request, text) => {
    expect(match(request)).toEqual({ id: 'search', params: { text } });
  });

  it.each([
    ['Schalte auf den dunklen Modus', 'dark'],
    ['Wechsle zum hellen Farbschema', 'light'],
    ['Switch to dark mode', 'dark'],
    ['Switch to light theme', 'light'],
  ])('switches the colour scheme for "%s"', (request, theme) => {
    expect(match(request)).toEqual({ id: 'switch-theme', params: { theme } });
  });

  it.each([
    'Zeig mir die Dokumente',
    'Zeig mir die Vertriebspipeline',
    'Wechsle die Sprache auf Englisch',
    'Switch to English',
  ])('leaves "%s" to the other commands', (request) => {
    expect([
      'open-document',
      'move-deal',
      'search',
      'switch-theme',
    ]).not.toContain(match(request).id);
  });
});

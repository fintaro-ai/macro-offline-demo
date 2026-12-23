/**
 * In the example day the assistant says "Du", whatever it is asked, and
 * leads on to a question it can answer.
 *
 *   bunx vitest run --project demo src/demo/seed/kira-day/assistant.test.ts
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadDemoDomains } from '../../handlers';
import type { AiTurn } from '../../handlers/ai-agents-routines-search/ai/provider';
import {
  detectIntent,
  scriptedBeats,
} from '../../handlers/ai-agents-routines-search/ai/scripted';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import { loadDemoSeeds, seedWorld } from '..';
import { activateWorldPackById, DEMO_PEOPLE } from '../world';
import { ALPENBLICK_PACK } from '../world/alpenblick';
import { KIRA_PACK } from '../world/kira';

const kit = vi.hoisted(() => ({ id: 'kira' }));
vi.mock('../../agent/persona/current', async () => {
  const { housePersonaForKit } = await import('../../agent/persona/persona');
  return { bootHousePersona: () => housePersonaForKit(kit.id) };
});

const store = new DemoStore('de');
const FORMAL = /\b(Sie|Ihnen|Ihre?[nmrs]?)\b/;

function answer(text: string): string {
  const turn: Partial<AiTurn> = {
    store,
    viewerId: DEMO_PEOPLE[0]!.userId,
    text,
    intent: detectIntent(text, false),
    locale: 'de',
    now: new Date(),
    mentions: [],
  };
  // Only what the search tool reads is missing.
  return scriptedBeats({ ...turn, retrieve: () => [] } as unknown as AiTurn)
    .flatMap((beat) => (beat.kind === 'text' ? [beat.text] : []))
    .join('');
}

beforeAll(async () => {
  activateWorldPackById(KIRA_PACK.id);
  await Promise.all([loadDemoDomains(), loadDemoSeeds()]);
  setDemoStore(store);
  await store.load({ locale: 'de', version: 1, seed: seedWorld, hooks: [] });
}, 180_000);

describe('the assistant in the example day', () => {
  it.each([
    ['asdf qwer', true],
    ['Wie wird das Wetter?', true],
    ['Hallo', true],
    ['Was kannst du?', true],
    ['Danke!', false],
    ['Suche asdf', false],
    ['Was steht heute an?', false],
    ['Zeig mir den Posteingang', false],
    ['Welche Aufgaben sind überfällig?', false],
  ])('says "Du" to: %s', (question, leadsOn) => {
    // Mails are quoted as they were written, and so are the subjects a
    // linked thread carries. Which mails are newest depends on the hour.
    const said = answer(question)
      .replace(/<m-document-mention>.*?<\/m-document-mention>/g, '')
      .replace(/: _[^\n]+_$/gm, '');
    expect(said).not.toMatch(FORMAL);
    expect(said).not.toContain('Workspace');
    expect(said.includes('„Was ist bei Nordlicht offen?“')).toBe(leadsOn);
  });

  it('says "Sie" in every other world', () => {
    activateWorldPackById(ALPENBLICK_PACK.id);
    kit.id = 'fintaro-workspace';
    expect(answer('Danke!')).toContain('Sagen Sie Bescheid');
    expect(answer('Was kannst du?')).toMatch(FORMAL);
    kit.id = 'kira';
    activateWorldPackById(KIRA_PACK.id);
  });
});

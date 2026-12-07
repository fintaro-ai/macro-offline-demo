/**
 * The chapter "gesamter-ablauf": its scenes in the order of the business
 * process, the house AI's own name in its lines, and the two things it does
 * outside the screens: the prospect's booking on the public booking link
 * and the copy of the offer template, each made once per world.
 *
 *   bunx vitest run --project demo src/demo/agent/scripts/gesamter-ablauf
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadDemoDomains } from '../../handlers';
import { bookingsTable } from '../../handlers/calendar-contacts-crm/scheduling/model';
import { catalogMarkdown } from '../../handlers/documents-editors/content';
import { emailTables } from '../../handlers/email/model';
import { tasksTable } from '../../handlers/tasks-projects-databases/tasks';
import { loadDemoSeeds, seedWorld } from '../../seed';
import { DEMO_COMPANIES } from '../../seed/world';
import { setDemoStore } from '../../store/current';
import { loadHooks } from '../../store/hooks';
import { DemoStore } from '../../store/store';
import type { AgentStep, ScriptContext } from '../core/script';
import { type AgentPersona, FINTARO_PERSONA } from '../persona/persona';
import { documentNamed } from './dokument-steps';
import {
  bookAsProspect,
  OFFER_TEMPLATE_KEY,
  offerFromTemplate,
  offerTemplate,
  PROCESS_BOOKING_ID,
  PROCESS_COMPANY,
  PROCESS_CONFIRMATION_ID,
  PROCESS_FOLLOW_UP_ID,
  WHOLE_PROCESS_CHAPTER,
} from './gesamter-ablauf';
import { AGENT_CHAPTERS, chaptersFor } from './index';
import { findCompanyByKey } from './mail-steps';
import { shareableDocuments } from './share-steps';

const store = new DemoStore('de');

/** Narration as its key and parameters, so a test reads who is named. */
const translate: ScriptContext['t'] = (key, params) =>
  `${key}${params ? ` ${JSON.stringify(params)}` : ''}`;

/** The house AI of another brand, with nothing of Fintaro's name. */
const KIRA: AgentPersona = { ...FINTARO_PERSONA, id: 'kira', name: 'Kira' };

function context(persona: AgentPersona = FINTARO_PERSONA): ScriptContext {
  return {
    locale: 'de',
    language: 'de',
    touch: false,
    t: translate,
    worldT: translate,
    text: (choice) => choice.de,
    store,
    brands: { activeId: 'kit', kits: [] },
    now: () => new Date(),
    persona,
  };
}

function steps(persona?: AgentPersona): AgentStep[] {
  return WHOLE_PROCESS_CHAPTER.build(context(persona)).flatMap(
    (scene) => scene.steps
  );
}

function said(persona?: AgentPersona): string[] {
  return steps(persona).flatMap((step) =>
    step.kind === 'say' ? [step.text] : []
  );
}

beforeAll(async () => {
  setDemoStore(store);
  expect(await loadDemoDomains()).toEqual([]);
  expect(await loadDemoSeeds()).toEqual([]);
  await store.load({
    locale: 'de',
    version: 1,
    seed: seedWorld,
    hooks: loadHooks(),
  });
}, 120_000);

describe('the whole process as a chapter', () => {
  it('walks the five steps in order and ends with a recap', () => {
    expect(
      WHOLE_PROCESS_CHAPTER.build(context()).map((scene) => scene.id)
    ).toEqual(['book', 'write', 'offer', 'contract', 'pipeline', 'recap']);
  });

  it('is played on request, on desktop, and offered by the link card', () => {
    expect(WHOLE_PROCESS_CHAPTER.inTour).toBe(false);
    expect(WHOLE_PROCESS_CHAPTER.touch).toBe(false);
    expect(AGENT_CHAPTERS).toContain(WHOLE_PROCESS_CHAPTER);
    expect(chaptersFor(false)).toContain(WHOLE_PROCESS_CHAPTER);
    expect(chaptersFor(true)).not.toContain(WHOLE_PROCESS_CHAPTER);
  });

  it('names the house AI of the brand it plays under', () => {
    const lines = said(KIRA);
    expect(lines).toContainEqual(
      expect.stringContaining('demo.wholeFlowIntro {"name":"Kira"}')
    );
    expect(lines.join('\n')).not.toContain('Fintaro');
    expect(said()).toContainEqual(
      expect.stringContaining('demo.wholeFlowIntro {"name":"Fintaro"}')
    );
  });

  it('works with the customer of the seeded deal, contract and thread', () => {
    const company = findCompanyByKey(context(), PROCESS_COMPANY);
    expect(company?.name).toBe('Bäckerei Steinbauer GmbH');
    const lines = said().join('\n');
    expect(lines).toContain('Monika Steinbauer');
    expect(lines).toContain('demo.wholeFlowContract');
    expect(lines).toContain('demo.wholeFlowPipeline');
    // The contract is sent to the customer by her first name, as the app's
    // button says it, and the deal is moved to the won stage.
    const labels = steps().flatMap((step) =>
      'label' in step && step.label ? [step.label] : []
    );
    expect(labels).toEqual(
      expect.arrayContaining([
        'the prospect books the intro call',
        'copy the offer template',
        'send for signature',
        'open the stage of Bäckerei Steinbauer GmbH',
      ])
    );
  });
});

describe('what the chapter does outside the screens', () => {
  it('books the intro call once, with its confirmation and follow-up', async () => {
    const company = findCompanyByKey(context(), PROCESS_COMPANY);
    if (!company) throw new Error('missing company');
    expect(await bookAsProspect(store, company, new Date())).toBe(true);
    const booking = bookingsTable(store).get(PROCESS_BOOKING_ID);
    expect(booking?.email).toBe(company.contacts[0]?.email);
    expect(booking?.status).toBe('confirmed');
    expect(
      emailTables(store).threads.get(PROCESS_CONFIRMATION_ID)
    ).toBeDefined();
    expect(tasksTable(store).get(PROCESS_FOLLOW_UP_ID)).toBeDefined();

    // Played again, the same booking stands.
    const count = bookingsTable(store).list().length;
    expect(await bookAsProspect(store, company, new Date())).toBe(true);
    expect(bookingsTable(store).list()).toHaveLength(count);
  });

  it('starts from a neutral template that names no customer', async () => {
    const template = offerTemplate(context());
    expect(template?.name).toBe('Vorlage Angebot');
    for (const locale of ['de', 'en'] as const) {
      const markdown = await catalogMarkdown(OFFER_TEMPLATE_KEY, locale);
      expect(markdown).toBeTruthy();
      for (const company of DEMO_COMPANIES) {
        expect(markdown).not.toContain(company.name.split(' ')[0]);
      }
    }
  });

  it('copies the offer template once, under the customer’s name', async () => {
    const name = 'Angebot Bäckerei Steinbauer GmbH';
    expect(documentNamed(context(), name)).toBeUndefined();
    const before = new Set(shareableDocuments(context()).map((row) => row.id));
    const first = await offerFromTemplate(context(), name);
    expect(first?.name).toBe(name);
    expect(before.has(first?.id ?? '')).toBe(false);
    // The template itself stays as it was.
    expect(offerTemplate(context())?.name).toBe('Vorlage Angebot');
    const again = await offerFromTemplate(context(), name);
    expect(again?.id).toBe(first?.id);
  });
});

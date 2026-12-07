import { beforeAll, describe, expect, it } from 'vitest';
import { loadDemoDomains } from '../../handlers';
import { emailTables } from '../../handlers/email/model';
import { loadDemoSeeds, seedWorld } from '../../seed';
import type { DemoCompanyRow } from '../../seed/world';
import { setDemoStore } from '../../store/current';
import { loadHooks } from '../../store/hooks';
import { DemoStore } from '../../store/store';
import type { ScriptContext } from '../core/script';
import {
  type AgentPersona,
  FINTARO_PERSONA,
  KIRA_PERSONA,
} from '../persona/persona';
import { FINTARO_OFFER_CHAPTER } from './fintaro-angebot';
import { FINTARO_MAIL_CHAPTER } from './fintaro-postfach';
import { inInbox, offerParagraphs, routineThreads } from './fintaro-steps';
import { FINTARO_BOOKING_CHAPTER } from './fintaro-termin';
import { tourScenes } from './index';
import { findCompanyByKey, findCompanyThread } from './mail-steps';

const store = new DemoStore('de');

/** Narration as its key and parameters, so a test reads who is named. */
const translate: ScriptContext['t'] = (key, params) =>
  `${key}${params ? ` ${JSON.stringify(params)}` : ''}`;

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
    now: () => new Date(2026, 11, 2, 10, 30),
    persona,
  };
}

function said(
  chapter: {
    build: (context: ScriptContext) => { steps: { kind: string }[] }[];
  },
  with_: ScriptContext
): string[] {
  return chapter
    .build(with_)
    .flatMap((scene) => scene.steps)
    .flatMap((step) =>
      step.kind === 'say' && 'text' in step ? [String(step.text)] : []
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

describe('the routine mail the agent learns to put away', () => {
  it('is in the inbox, waits for no reply and does not come from a customer', () => {
    const threads = routineThreads(context(), 2);
    expect(threads).toHaveLength(2);
    for (const thread of threads) {
      expect(thread.subject).not.toBe('');
      expect(thread.subject).not.toMatch(/^(aw|re):/i);
      expect(inInbox(context(), thread.id)).toBe(true);
      const row = emailTables(store).threads.get(thread.id);
      expect(row?.focus?.needsReply ?? false).toBe(false);
      expect(
        emailTables(store).messages.list(
          (message) => message.threadId === thread.id
        )
      ).toHaveLength(1);
    }
    const domains = store
      .table<DemoCompanyRow>('companies')
      .list()
      .map((company) => company.domain);
    for (const thread of threads) {
      const [message] = emailTables(store).messages.list(
        (entry) => entry.threadId === thread.id
      );
      expect(domains).not.toContain(message?.from?.email.split('@')[1]);
    }
    const customer = findCompanyByKey(context(), 'feldkirch');
    const customerThread =
      customer && findCompanyThread(context(), customer.id);
    expect(threads.map((thread) => thread.id)).not.toContain(
      customerThread?.id
    );
  });
});

describe('the offer the agent writes', () => {
  it('greets the recipient and names the company and its price', () => {
    const company = findCompanyByKey(context(), 'feldkirch');
    if (!company) throw new Error('the seed has no such company');
    const [greeting, body, terms] = offerParagraphs(
      context(),
      'Frau Muster',
      company
    );
    expect(greeting).toContain('Frau Muster');
    expect(body).toContain(company.name);
    expect(body).toMatch(/€/);
    expect(terms).toContain('fintaroOfferTerms');
  });
});

describe("the agent's three training chapters", () => {
  it('builds the offer chapter: meet, show, write, check', () => {
    const scenes = FINTARO_OFFER_CHAPTER.build(context());
    expect(scenes.map((scene) => scene.id)).toEqual([
      'meet',
      'show',
      'write',
      'check',
    ]);
  });

  it('builds the inbox chapter: meet, show, repeat, check', () => {
    const scenes = FINTARO_MAIL_CHAPTER.build(context());
    expect(scenes.map((scene) => scene.id)).toEqual([
      'meet',
      'show',
      'repeat',
      'check',
    ]);
  });

  it('builds the booking chapter: read, book, check', () => {
    const scenes = FINTARO_BOOKING_CHAPTER.build(context());
    expect(scenes.map((scene) => scene.id)).toEqual(['read', 'book', 'check']);
  });

  it('plays only the inbox chapter on phones, where a thread is its own screen', () => {
    expect(FINTARO_MAIL_CHAPTER.touch).toBe(true);
    expect(FINTARO_OFFER_CHAPTER.touch).toBe(false);
    expect(FINTARO_BOOKING_CHAPTER.touch).toBe(false);
    const [thread] = routineThreads(context(), 1);
    if (!thread) throw new Error('the seed has no routine mail');
    const routes = (touch: boolean) =>
      FINTARO_MAIL_CHAPTER.build({ ...context(), touch })
        .flatMap((scene) => scene.steps)
        .flatMap((step) =>
          step.kind === 'waitFor' && 'route' in step && step.route
            ? [step.route]
            : []
        )
        .filter(
          (route): route is RegExp =>
            route instanceof RegExp && route.source.includes(thread.id)
        );
    expect(routes(true).length).toBeGreaterThan(0);
    for (const route of routes(true)) {
      expect(route.test(`/email/${thread.id}`)).toBe(true);
      expect(route.test(`/mail/${thread.id}`)).toBe(true);
    }
    for (const route of routes(false)) {
      expect(route.test(`/email/${thread.id}`)).toBe(false);
    }
  });

  it('starts every scene from a known place', () => {
    for (const chapter of [
      FINTARO_OFFER_CHAPTER,
      FINTARO_MAIL_CHAPTER,
      FINTARO_BOOKING_CHAPTER,
    ]) {
      for (const scene of chapter.build(context())) {
        const kinds = scene.steps.slice(0, 3).map((step) => step.kind);
        expect(
          kinds.some(
            (kind) => kind === 'navigate' || kind === 'click' || kind === 'call'
          ),
          `${chapter.id}:${scene.id}`
        ).toBe(true);
      }
    }
  });

  it('speaks as the persona of the brand, not as a fixed name', () => {
    const other: AgentPersona = {
      ...FINTARO_PERSONA,
      id: 'other',
      name: 'Berta',
    };
    for (const chapter of [
      FINTARO_OFFER_CHAPTER,
      FINTARO_MAIL_CHAPTER,
      FINTARO_BOOKING_CHAPTER,
    ]) {
      const lines = said(chapter, context(other)).join('\n');
      expect(lines, chapter.id).toContain('"name":"Berta"');
      expect(lines, chapter.id).not.toContain('Fintaro');
    }
  });

  it('names Kira in every chapter, scene and card title under a Kira kit', () => {
    const kira = context(KIRA_PERSONA);
    const titles = [
      FINTARO_OFFER_CHAPTER,
      FINTARO_MAIL_CHAPTER,
      FINTARO_BOOKING_CHAPTER,
    ].flatMap((chapter) =>
      tourScenes({ ...kira, touch: false }, chapter.id).flatMap((scene) => [
        scene.title,
        scene.chapterTitle ?? '',
      ])
    );
    const named = titles.filter((title) => title.includes('{"name"'));
    // Each chapter title, and the scenes whose title names the persona.
    expect(named.length).toBeGreaterThan(0);
    for (const title of named) expect(title).toContain('"name":"Kira"');
    expect(titles.join('\n')).not.toContain('Fintaro');
    for (const title of titles.filter((entry) =>
      /fintaro(Chapter\w+Title|OfferSceneMeet|OfferSceneWrite|MailSceneRepeat|BookSceneBook)/.test(
        entry
      )
    )) {
      expect(title).toContain('"name":"Kira"');
    }
  });
});

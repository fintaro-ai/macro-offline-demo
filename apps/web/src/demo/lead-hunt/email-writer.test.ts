import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { subscribeTopic } from '../graphql/pubsub';
import { seedWorld } from '../seed';
import { setDemoStore } from '../store/current';
import { DemoStore } from '../store/store';
import '../seed/auth';
import '../seed/email';
import '../handlers/email/index';
import { emailTables } from '../handlers/email/model';
import {
  DRAFTS_TAB_SEARCH,
  draftRowSelector,
  draftThreadPatches,
  findDraftRow,
  findDraftsTab,
  publishDraftPatches,
} from './email-surface';
import {
  createEmailWriter,
  LEAD_COUNT,
  signatureOf,
  viewerFirstName,
} from './email-writer';
import { leadHuntIds } from './ids';
import type { Lead } from './types';

const store = new DemoStore('de');

function lead(n: number): Lead {
  return {
    n,
    company: `Testfirma ${n}`,
    city: 'Salzburg',
    country: 'AT',
    industry: { de: 'Heizung', en: 'Heating' },
    employees: 20 + n,
    score: 80,
    fit: 'high',
    contactRole: { de: 'Vertrieb', en: 'Sales' },
    email: `vertrieb${n}@testfirma${n}.example`,
    reason: { de: 'passt', en: 'fits' },
    subject: { de: `Betreff ${n} für Sie`, en: `Subject ${n} for you` },
    body: {
      de: `Guten Tag,\nwir möchten Ihnen etwas zeigen (${n}).\nÜber eine Antwort freuen wir uns.`,
      en: `Hello,\nwe would like to show you something (${n}).\nWe look forward to a reply.`,
    },
  };
}

const db = () => emailTables(store);
const huntMessages = () =>
  db().messages.list((m) =>
    Array.from({ length: LEAD_COUNT }, (_, i) =>
      leadHuntIds.draft(i + 1)
    ).includes(m.id)
  );
const huntThreads = () =>
  db().threads.list((t) =>
    Array.from({ length: LEAD_COUNT }, (_, i) =>
      leadHuntIds.thread(i + 1)
    ).includes(t.id)
  );

beforeAll(async () => {
  setDemoStore(store);
  await store.load({
    locale: 'de',
    version: 99492,
    seed: seedWorld,
    hooks: [],
  });
}, 90_000);
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  createEmailWriter().purge();
});

/** Types `text` into a lead's field in small pieces, as the session does. */
function typeText(
  writer: ReturnType<typeof createEmailWriter>,
  n: number,
  field: 'subject' | 'body',
  text: string
) {
  for (const word of text.match(/\S+\s*/g) ?? []) {
    writer.insert(n, field, word);
    vi.advanceTimersByTime(120);
  }
}

describe('email writer', () => {
  it('creates a draft with the recipient and empty text on open', () => {
    const writer = createEmailWriter();
    writer.open(lead(1), 'Lena');
    const draft = db().messages.get(leadHuntIds.draft(1));
    expect(draft?.isDraft).toBe(true);
    expect(draft?.subject).toBe('');
    expect(draft?.to[0]?.email).toBe('vertrieb1@testfirma1.example');
    expect(draft?.threadId).toBe(leadHuntIds.thread(1));
    expect(db().threads.get(leadHuntIds.thread(1))).toBeDefined();
  });

  it('buffers typing, coalesces writes and ends with the exact text and signature', () => {
    const writer = createEmailWriter();
    const first = lead(1);
    writer.open(first, 'Lena');
    typeText(writer, 1, 'subject', first.subject.de);
    typeText(writer, 1, 'body', first.body.de);
    writer.done(1);
    const draft = db().messages.get(leadHuntIds.draft(1))!;
    expect(draft.subject).toBe(first.subject.de);
    expect(draft.bodyText).toBe(`${first.body.de}\n\n${signatureOf('Lena')}`);
    expect(draft.bodyText?.endsWith('—\nLena')).toBe(true);
    expect(draft.bodyHtml).toContain('<p>Guten Tag,</p>');
    expect(draft.isDraft).toBe(true);
  });

  it('writes what was typed after the buffer time, not on every keystroke', () => {
    const writer = createEmailWriter({ flushMs: 400 });
    writer.open(lead(1), 'Lena');
    const generation = () =>
      db().messages.get(leadHuntIds.draft(1))!.draftGeneration;
    const before = generation();
    writer.insert(1, 'body', 'Gu');
    writer.insert(1, 'body', 'ten');
    expect(generation()).toBe(before);
    vi.advanceTimersByTime(399);
    expect(generation()).toBe(before);
    vi.advanceTimersByTime(2);
    expect(generation()).toBe(before + 1);
    expect(db().messages.get(leadHuntIds.draft(1))?.bodyText).toBe('Guten');
  });

  it('shortens the text when the typist deletes a slip', () => {
    const writer = createEmailWriter();
    writer.open(lead(1), 'Lena');
    writer.insert(1, 'body', 'Guten Tga');
    writer.remove(1, 'body', 2);
    writer.insert(1, 'body', 'ag');
    writer.flushAll();
    expect(db().messages.get(leadHuntIds.draft(1))?.bodyText).toBe('Guten Tag');
    writer.remove(1, 'body', 3);
    writer.flushAll();
    expect(db().messages.get(leadHuntIds.draft(1))?.bodyText).toBe('Guten ');
  });

  it('flushes at a word end once the minimum gap has passed', () => {
    const writer = createEmailWriter({ flushMs: 400, minGapMs: 200 });
    writer.open(lead(1), 'Lena');
    vi.advanceTimersByTime(250);
    writer.insert(1, 'body', 'Guten ');
    expect(db().messages.get(leadHuntIds.draft(1))?.bodyText).toBe('Guten ');
    vi.advanceTimersByTime(50);
    writer.insert(1, 'body', 'Tag ');
    // Too soon after the last write: left to the timer.
    expect(db().messages.get(leadHuntIds.draft(1))?.bodyText).toBe('Guten ');
    vi.advanceTimersByTime(400);
    expect(db().messages.get(leadHuntIds.draft(1))?.bodyText).toBe(
      'Guten Tag '
    );
  });

  it('replays to the same end state: six drafts, six threads', () => {
    const run = (locale: 'de' | 'en') => {
      const writer = createEmailWriter();
      writer.purge();
      for (let n = 1; n <= LEAD_COUNT; n += 1) {
        const l = lead(n);
        writer.open(l, 'Lena');
        typeText(writer, n, 'subject', l.subject[locale]);
        writer.insert(n, 'body', l.body[locale].slice(0, 12));
        writer.done(n);
      }
      return huntMessages().map((m) => [m.id, m.subject, m.bodyText]);
    };
    const first = run('de');
    const second = run('de');
    expect(first).toHaveLength(LEAD_COUNT);
    expect(huntThreads()).toHaveLength(LEAD_COUNT);
    expect(second).toEqual(first);
    // A second run without `purge` in between (stop and start) writes the same rows.
    const writer = createEmailWriter();
    for (let n = 1; n <= LEAD_COUNT; n += 1) {
      writer.open(lead(n), 'Lena');
      writer.done(n);
    }
    expect(huntMessages()).toHaveLength(LEAD_COUNT);
    expect(huntThreads()).toHaveLength(LEAD_COUNT);
  });

  it('never sends: no send rows and no scheduled answer', () => {
    const sends = db().sends.count();
    const writer = createEmailWriter();
    for (let n = 1; n <= 3; n += 1) {
      writer.open(lead(n), 'Lena');
      writer.done(n);
    }
    vi.advanceTimersByTime(60_000);
    expect(db().sends.count()).toBe(sends);
    expect(
      huntMessages().every(
        (m) => m.isDraft && !m.isSent && m.scheduledSendStatus === null
      )
    ).toBe(true);
    expect(db().threads.get(leadHuntIds.thread(1))?.inboxVisible).toBe(false);
  });

  it('does not bring back a draft the visitor discarded or sent', () => {
    const writer = createEmailWriter();
    writer.open(lead(1), 'Lena');
    writer.open(lead(2), 'Lena');
    db().messages.remove(leadHuntIds.draft(1));
    db().messages.update(leadHuntIds.draft(2), {
      isDraft: false,
      isSent: true,
    });
    writer.insert(1, 'body', 'Guten ');
    writer.insert(2, 'body', 'Guten ');
    writer.done(1);
    writer.done(2);
    expect(db().messages.get(leadHuntIds.draft(1))).toBeUndefined();
    expect(db().messages.get(leadHuntIds.draft(2))?.isSent).toBe(true);
    expect(db().messages.get(leadHuntIds.draft(2))?.bodyText).not.toContain(
      'Guten'
    );
    expect(console.warn).toHaveBeenCalledTimes(2);
    // The skipped lead stays skipped: no second message.
    writer.insert(1, 'body', 'x');
    writer.flushAll();
    expect(console.warn).toHaveBeenCalledTimes(2);
  });

  it('ignores typing for a lead that was never opened', () => {
    const writer = createEmailWriter();
    writer.insert(4, 'body', 'Guten');
    writer.remove(4, 'subject', 2);
    writer.done(4);
    writer.flushAll();
    expect(db().messages.get(leadHuntIds.draft(4))).toBeUndefined();
  });

  it('purges every lead-hunt draft and thread, and only those', () => {
    const writer = createEmailWriter();
    const others = db().messages.count();
    for (let n = 1; n <= LEAD_COUNT; n += 1) writer.open(lead(n), 'Lena');
    expect(db().messages.count()).toBe(others + LEAD_COUNT);
    writer.purge();
    expect(huntMessages()).toHaveLength(0);
    expect(huntThreads()).toHaveLength(0);
    expect(db().messages.count()).toBe(others);
    writer.purge();
    expect(db().messages.count()).toBe(others);
  });

  it('stops buffered writes after purge', () => {
    const writer = createEmailWriter();
    writer.open(lead(1), 'Lena');
    writer.insert(1, 'body', 'Guten');
    writer.purge();
    vi.advanceTimersByTime(1_000);
    expect(db().messages.get(leadHuntIds.draft(1))).toBeUndefined();
  });

  it('reports each write round to onFlush with the changed threads', () => {
    const onFlush = vi.fn();
    const writer = createEmailWriter({ onFlush });
    writer.open(lead(1), 'Lena');
    expect(onFlush).toHaveBeenLastCalledWith(store, [leadHuntIds.thread(1)]);
    writer.open(lead(2), 'Lena');
    writer.insert(1, 'body', 'a');
    writer.insert(2, 'body', 'b');
    vi.advanceTimersByTime(500);
    expect(onFlush).toHaveBeenLastCalledWith(store, [
      leadHuntIds.thread(1),
      leadHuntIds.thread(2),
    ]);
    const calls = onFlush.mock.calls.length;
    writer.flushAll();
    expect(onFlush).toHaveBeenCalledTimes(calls);
  });

  it('reads the viewer first name from the signed-in user', () => {
    expect(viewerFirstName(store)).not.toBe('');
  });
});

describe('email surface', () => {
  it('names the Drafts tab route and the row of a lead', () => {
    expect(DRAFTS_TAB_SEARCH).toEqual({ mail: { tab: 'drafts' } });
    expect(draftRowSelector(2)).toBe(
      `[data-entity-id="${leadHuntIds.thread(2)}"]`
    );
  });

  it('finds nothing without a page', () => {
    expect(
      findDraftRow(1, { querySelectorAll: () => [] } as unknown as ParentNode)
    ).toBeUndefined();
    expect(
      findDraftsTab({ querySelectorAll: () => [] } as unknown as ParentNode)
    ).toBeUndefined();
  });

  it('builds a Soup patch per draft thread and publishes them', async () => {
    const writer = createEmailWriter();
    writer.open(lead(1), 'Lena');
    const patches = draftThreadPatches(store, [
      leadHuntIds.thread(1),
      leadHuntIds.thread(5),
    ]);
    expect(patches).toHaveLength(1);
    expect(patches[0]).toMatchObject({
      __typename: 'SoupUpdated',
      item: { id: leadHuntIds.thread(1) },
    });
    const stream = subscribeTopic('soupUpdates', {});
    publishDraftPatches(store, [leadHuntIds.thread(1)]);
    const next = await stream.next();
    expect(next.done).toBe(false);
    await stream.return?.(undefined);
  });
});

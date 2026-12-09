/**
 * The cover mail's adapter over a real demo store: the draft appears with
 * its recipient, grows as it is typed, ends with the exact text, is never
 * sent, and a second run replaces it instead of adding another.
 */
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { seedWorld } from '../../../seed';
import { setDemoStore } from '../../../store/current';
import { DemoStore } from '../../../store/store';
import '../../../seed/auth';
import '../../../seed/email';
import '../../../handlers/email/index';
import { emailTables } from '../../../handlers/email/model';
import type {
  AdapterEnv,
  AgentSpec,
  OverlayAnchor,
  PresenceOverlay,
  Rect,
} from '../../types';
import { createMailDraftAdapter, type MailDraftDeps } from './mail-draft';
import { CUSTOMER_MAIL } from './offer-data';
import {
  MAIL_BODY,
  MAIL_SUBJECT,
  MAIL_SUBJECT_TEXT,
  mailBody,
} from './plan-mail';
import { MAIL_DRAFT_ID, MAIL_THREAD_ID, partById } from './team-parts';

const store = new DemoStore('de');
const LENA: AgentSpec = {
  id: 'lena',
  name: 'Lena',
  color: 'orange',
  role: 'editor',
};
const file = partById('mail')!.file;

const db = () => emailTables(store);

beforeAll(async () => {
  setDemoStore(store);
  await store.load({
    locale: 'de',
    version: 99493,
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
});

type Rig = {
  adapter: ReturnType<typeof createMailDraftAdapter>;
  env: AdapterEnv;
  placed: Map<string, OverlayAnchor | undefined>;
  routes: string[];
  written: (readonly string[])[];
  rowAt: { current: Rect | undefined };
};

function rig(extra: Partial<MailDraftDeps> = {}): Rig {
  const placed = new Map<string, OverlayAnchor | undefined>();
  const routes: string[] = [];
  const written: (readonly string[])[] = [];
  const rowAt: { current: Rect | undefined } = { current: undefined };
  const overlay: PresenceOverlay = {
    place: (id, anchor) => placed.set(id, anchor),
  };
  const adapter = createMailDraftAdapter({
    store: () => store,
    onWritten: (_store, ids) => written.push(ids),
    showRoute: (route) => routes.push(route),
    rowRect: () => rowAt.current,
    rowShown: async () => undefined,
    ...extra,
  });
  const env: AdapterEnv = {
    locale: 'de',
    touch: false,
    signal: new AbortController().signal,
    overlay,
  };
  return { adapter, env, placed, routes, written, rowAt };
}

function type(r: Rig, target: string, text: string) {
  for (const word of text.match(/\S+\s*/g) ?? []) {
    r.adapter.apply({ kind: 'insert', target, text: word }, LENA, r.env);
    vi.advanceTimersByTime(120);
  }
}

async function play(r: Rig) {
  await r.adapter.prepare(file, r.env);
  r.adapter.apply(
    { kind: 'mail-to', email: CUSTOMER_MAIL, name: 'Donautal' },
    LENA,
    r.env
  );
  type(r, MAIL_SUBJECT, MAIL_SUBJECT_TEXT.de);
  type(r, MAIL_BODY, mailBody().de);
  await r.adapter.finish(file, r.env);
}

const drafts = () =>
  db().messages.list((message) => message.id === MAIL_DRAFT_ID);

describe('the cover mail adapter', () => {
  it('starts the draft with the recipient and no text', async () => {
    const r = rig();
    await r.adapter.prepare(file, r.env);
    expect(drafts()).toHaveLength(0);
    r.adapter.apply(
      { kind: 'mail-to', email: CUSTOMER_MAIL, name: 'Donautal' },
      LENA,
      r.env
    );
    const draft = db().messages.get(MAIL_DRAFT_ID);
    expect(draft?.isDraft).toBe(true);
    expect(draft?.threadId).toBe(MAIL_THREAD_ID);
    expect(draft?.to[0]?.email).toBe(CUSTOMER_MAIL);
    expect(draft?.subject).toBe('');
    expect(db().threads.get(MAIL_THREAD_ID)).toBeDefined();
  });

  it('ends with the exact subject and text as a draft', async () => {
    const r = rig();
    await play(r);
    const draft = db().messages.get(MAIL_DRAFT_ID);
    expect(draft?.subject).toBe(MAIL_SUBJECT_TEXT.de);
    expect(draft?.bodyText).toBe(mailBody().de);
    expect(draft?.bodyHtml).toBeTruthy();
    expect(draft?.isDraft).toBe(true);
  });

  it('grows while it is typed, not only at the end', async () => {
    const r = rig();
    await r.adapter.prepare(file, r.env);
    r.adapter.apply({ kind: 'mail-to', email: CUSTOMER_MAIL }, LENA, r.env);
    type(r, MAIL_BODY, mailBody().de.slice(0, 40));
    const midway = db().messages.get(MAIL_DRAFT_ID)?.bodyText ?? '';
    expect(midway.length).toBeGreaterThan(0);
    expect(mailBody().de.startsWith(midway)).toBe(true);
    expect(midway.length).toBeLessThan(mailBody().de.length);
  });

  it('never sends: no send row exists for the draft', async () => {
    const r = rig();
    await play(r);
    const sends = db().sends.list((row) => row.messageId === MAIL_DRAFT_ID);
    expect(sends).toHaveLength(0);
    expect(db().messages.get(MAIL_DRAFT_ID)?.isDraft).toBe(true);
  });

  it('tells the open lists which thread changed', async () => {
    const r = rig();
    await play(r);
    expect(r.written.length).toBeGreaterThan(0);
    expect(r.written.every((ids) => ids.includes(MAIL_THREAD_ID))).toBe(true);
  });

  it('replaces the draft on a second run instead of adding another', async () => {
    const r = rig();
    await play(r);
    await play(r);
    expect(drafts()).toHaveLength(1);
    expect(
      db().threads.list((thread) => thread.id === MAIL_THREAD_ID)
    ).toHaveLength(1);
    expect(db().messages.get(MAIL_DRAFT_ID)?.bodyText).toBe(mailBody().de);
  });

  it('takes the draft away on reset', async () => {
    const r = rig();
    await play(r);
    await r.adapter.reset(file, r.env);
    expect(drafts()).toHaveLength(0);
    expect(db().threads.get(MAIL_THREAD_ID)).toBeUndefined();
  });

  it('stops writing when the visitor discards the draft', async () => {
    const r = rig();
    await r.adapter.prepare(file, r.env);
    r.adapter.apply({ kind: 'mail-to', email: CUSTOMER_MAIL }, LENA, r.env);
    db().messages.remove(MAIL_DRAFT_ID);
    type(r, MAIL_BODY, 'Guten Tag, noch ein Satz ');
    vi.advanceTimersByTime(2000);
    await r.adapter.finish(file, r.env);
    expect(db().messages.get(MAIL_DRAFT_ID)).toBeUndefined();
  });

  it('shows the Drafts list for the file and draws a box cursor on the row', async () => {
    const r = rig();
    r.rowAt.current = { left: 10, top: 20, width: 300, height: 48 };
    await r.adapter.prepare(file, r.env);
    await r.adapter.open(file, r.env);
    expect(r.routes.at(-1)).toBe(file.route({ touch: false }));
    r.adapter.apply({ kind: 'mail-to', email: CUSTOMER_MAIL }, LENA, r.env);
    type(r, MAIL_BODY, 'Hallo zusammen ');
    const anchor = r.placed.get('lena');
    expect(anchor?.kind).toBe('box');
    expect(anchor?.rects()).toEqual([r.rowAt.current]);
    r.rowAt.current = undefined;
    expect(anchor?.rects()).toEqual([]);
    r.adapter.presence(LENA, undefined, r.env);
    expect(r.placed.get('lena')).toBeUndefined();
  });

  it('ignores ops it does not know', async () => {
    const r = rig();
    await r.adapter.prepare(file, r.env);
    r.adapter.apply({ kind: 'bogus' }, LENA, r.env);
    r.adapter.apply(
      { kind: 'insert', target: 'elsewhere', text: 'x' },
      LENA,
      r.env
    );
    vi.advanceTimersByTime(2000);
    expect(drafts()).toHaveLength(0);
  });
});

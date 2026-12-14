import { beforeEach, expect, it } from 'vitest';
import { handleDemoRequest } from '../../../runtime/router';
import { DEMO_PEOPLE, DEMO_VIEWER } from '../../../seed/world';
import { setDemoStore } from '../../../store/current';
import { memoryPersistence } from '../../../store/persistence';
import { DemoStore } from '../../../store/store';
import '../../documents-editors/dss/artifacts';
import { DASHBOARD_PROVIDER } from './dashboard';
import { readPrompt } from './mentions';
import type { AiTurn, Beat } from './provider';

const CREATE =
  'Erstelle das Dashboard „Standortvergleich“ mit Stornos pro Monat, Montagsvergleich.';
let store: DemoStore;

beforeEach(async () => {
  store = new DemoStore('de');
  await store.load({
    locale: 'de',
    version: 1,
    seed: (locale, now) => ({
      locale,
      version: 1,
      seededAt: now.toISOString(),
      session: { signedIn: true, userId: DEMO_VIEWER.userId },
      tables: {},
      kv: {},
    }),
    persistence: memoryPersistence(),
    hooks: [],
  });
  setDemoStore(store);
});

async function ask(prompt: string, options: Partial<AiTurn> = {}) {
  const result = await DASHBOARD_PROVIDER.answer({
    ...readPrompt(prompt),
    sessionId: 'native-chat',
    prompt,
    intent: 'free-form',
    locale: 'de',
    model: 'demo',
    history: [],
    store,
    viewerId: DEMO_VIEWER.userId,
    now: new Date(),
    signal: new AbortController().signal,
    retrieve: () => [],
    ...options,
  });
  const beats: Beat[] = [];
  if (result) {
    for await (const beat of result) beats.push(beat);
  }
  const text = beats
    .flatMap((b) => (b.kind === 'text' ? [b.text] : []))
    .join('');
  const history: AiTurn['history'] = [{ role: 'assistant', text }];
  return { beats, text, history, mentions: readPrompt(text).mentions };
}

async function list() {
  const result = await handleDemoRequest(
    new Request('https://demo.invalid/dss/my-dashboards')
  );
  expect(result.status).toBe(200);
  return (await result.json()).dashboards;
}

it('opens and cites the saved Drive artifact and edits the same document across turns', async () => {
  const answer = await ask(CREATE);
  const [board] = await list();
  expect(board).toEqual({
    id: expect.any(String),
    pinned: false,
    published: null,
    title: 'Standortvergleich',
    blocks: ['stornos', 'montage'],
    version: 1,
  });
  expect(answer.beats).toContainEqual({
    kind: 'open',
    path: '/artifact/' + board.id,
  });
  expect(answer.mentions).toEqual([
    {
      kind: 'document',
      blockName: 'artifact',
      id: board.id,
      name: board.title,
    },
  ]);
  const updated = await ask('Ergänze Cashflow', { history: answer.history });
  expect(await list()).toEqual([
    { ...board, blocks: ['stornos', 'montage', 'cashflow'], version: 2 },
  ]);
  await ask('Entferne Stornos', { history: updated.history });
  expect(await list()).toEqual([
    { ...board, blocks: ['montage', 'cashflow'], version: 3 },
  ]);
});

it('prefers an explicit artifact chip over a more recent dashboard and preserves selection order', async () => {
  const sales = await ask(
    'Create dashboard “Sales” with Sales pipeline, Won contract value.',
    { locale: 'en' }
  );
  const [board] = await list();
  expect(board.blocks).toEqual(['pipeline', 'umsatz']);
  const other = await ask(CREATE);
  const chip =
    sales.text.split('</m-document-mention>')[0] + '</m-document-mention>';
  const moved = await ask(chip + ' Umsatz nach oben', {
    history: other.history,
  });
  expect(moved.mentions[0]?.id).toBe(board.id);
  expect(await list()).toContainEqual({
    ...board,
    version: 2,
    blocks: ['umsatz', 'pipeline'],
  });
});

it('handles English follow-ups and skips duplicate creates and no-op edits', async () => {
  const prompt =
    'Create dashboard “Finance” with Net cash flow, First-year ROI.';
  const answer = await ask(prompt, { locale: 'en' });
  await ask(prompt, { locale: 'en' });
  await ask('Add cash flow', { locale: 'en', history: answer.history });
  const next = await ask('Add Project progress and Support tickets', {
    locale: 'en',
    history: answer.history,
  });
  await ask('Remove ROI', { locale: 'en', history: next.history });
  expect(await list()).toEqual([
    {
      id: answer.mentions[0]?.id,
      version: 3,
      title: 'Finance',
      pinned: false,
      published: null,
      blocks: ['cashflow', 'projekte', 'support'],
    },
  ]);
});

it('leaves questions, unrelated instructions, negations and ambiguous targets alone', async () => {
  const { history } = await ask(CREATE);
  const before = await list();
  for (const prompt of [
    'Wie erstelle ich ein Dashboard mit Umsatz?',
    'Erstelle das Dashboard „Beispiel“ mit ROI?',
    'Entferne Stornos nicht.',
    'Warum ist der Umsatz nach oben gegangen?',
    'Füge dem Teamkalender einen Termin hinzu.',
    'Add cashflow and delete the other dashboards',
  ]) {
    expect((await ask(prompt, { history })).beats).toEqual([]);
  }
  expect((await ask('Ergänze Cashflow')).beats).toEqual([]);
  await ask('Erstelle ein Dashboard mit Pipeline und unbekannten Daten');
  await ask('Entferne Stornos und Montagsvergleich', { history });
  expect(await list()).toEqual(before);
});

it('never creates or edits as a stale viewer, after cancellation or with another viewer’s chip', async () => {
  const owner = await ask(CREATE);
  const other = DEMO_PEOPLE.find((person) => person.key === 'sophie')!;
  store.setSession({ signedIn: true, userId: other.userId });
  await ask(CREATE);
  const cancelled = new AbortController();
  cancelled.abort();
  await ask(CREATE, { viewerId: other.userId, signal: cancelled.signal });
  await ask('Ergänze Cashflow', {
    history: owner.history,
    viewerId: other.userId,
  });
  expect(await list()).toEqual([]);
  store.setSession({ signedIn: true, userId: DEMO_VIEWER.userId });
  expect(await list()).toEqual([expect.objectContaining({ version: 1 })]);
});

it('understands module aliases and mixed template prompts without granting vault access', async () => {
  const created = await ask(
    'Erstelle das Dashboard „Mein Tag“ mit Posteingang, Meine Aufgaben, Termine der nächsten 7 Tage, Benachrichtigungen.'
  );
  expect((await list())[0].blocks).toEqual([
    'mail',
    'tasks',
    'calendar',
    'notifications',
  ]);
  await ask('Ergänze CRM und Teamumfrage', { history: created.history });
  expect((await list())[0].blocks).toEqual([
    'mail',
    'tasks',
    'calendar',
    'notifications',
    'companies',
    'umfrage',
  ]);
  await ask('Ergänze Passwörter und Anrufe', { history: created.history });
  expect((await list())[0].version).toBe(2);
});

it('accepts the quoted labels emitted by the dashboard composer and no partial matches', async () => {
  await ask(
    'Erstelle das Dashboard „Büro“ mit „Meine Verträge“, „Meine Buchungen“, „Dateien im Drive“, „Meine Routinen“.'
  );
  await ask(
    'Create dashboard “Office” with “My projects”, “Visible artifacts”, “Team poll”.',
    { locale: 'en' }
  );
  const rows = await list();
  expect(rows).toHaveLength(2);
  expect(
    rows.find((entry: { title: string }) => entry.title === 'Büro')?.blocks
  ).toEqual(['contracts', 'booking-links', 'documents', 'routines']);
  expect(
    rows.find((entry: { title: string }) => entry.title === 'Office')?.blocks
  ).toEqual(['tasks-projects', 'artifacts', 'umfrage']);
});

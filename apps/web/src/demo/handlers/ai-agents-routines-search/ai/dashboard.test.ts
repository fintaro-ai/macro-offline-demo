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
  expect(answer.text).toContain(
    'Version 1 enthält Stornos pro Monat, Montagsvergleich.'
  );
  const updated = await ask('Ergänze Cashflow', { history: answer.history });
  expect(await list()).toEqual([
    { ...board, blocks: ['stornos', 'montage', 'cashflow'], version: 2 },
  ]);
  expect(updated.text).toContain(
    'ist gespeichert. Version 2: + Netto-Cashflow (neuer Tab Liquidität).'
  );
  const removed = await ask('Entferne Stornos', { history: updated.history });
  expect(await list()).toEqual([
    { ...board, blocks: ['montage', 'cashflow'], version: 3 },
  ]);
  expect(removed.text).toContain('Version 3: \u2212 Stornos pro Monat.');
  expect(removed.text).not.toMatch(/Offline|Demo/);
});

it('ends each saved answer with two commands that work on the saved dashboard', async () => {
  const answer = await ask(CREATE);
  expect(answer.text).toMatch(
    /\n\nAls Nächstes zum Beispiel: „Ergänze Umsatz aus Abschlüssen“ oder „Montagsvergleich nach oben“\.$/
  );
  await ask('Ergänze Umsatz aus Abschlüssen', { history: answer.history });
  await ask('Montagsvergleich nach oben', { history: answer.history });
  expect((await list())[0].blocks).toEqual(['montage', 'stornos', 'umsatz']);
  const english = await ask('Create dashboard “Cash” with Net cash flow.', {
    locale: 'en',
  });
  expect(english.text).toMatch(
    /Next, for example: “Add Monthly cancellations” or “Add Monday comparison”\.$/
  );
});

it('asks with similar blocks when the verb is understood but the block is not', async () => {
  const { history } = await ask(CREATE);
  const before = await list();
  for (const prompt of [
    'Ergänze die Cashflow-Planung',
    'Füge die Liquiditätsplanung hinzu',
  ]) {
    const answer = await ask(prompt, { history });
    expect(answer.beats.some((beat) => beat.kind === 'open')).toBe(false);
    expect(answer.mentions.map((m) => m.id)).toEqual([before[0].id]);
    expect(answer.text).toContain('Welchen Baustein meinen Sie?');
    expect(answer.text).toContain('„Ergänze Netto-Cashflow“');
  }
  const moved = await ask('Schiebe die Montag-Kachel nach oben', { history });
  expect(moved.text).toContain('„Montagsvergleich nach oben“');
  const sized = await ask('Stornos größer', { history });
  expect(sized.text).toContain('Die Größe eines Bausteins lässt sich nicht');
  expect(sized.text).toContain('„Stornos pro Monat nach oben“');
  const english = await ask('Add the cash planning', {
    locale: 'en',
    history,
  });
  expect(english.text).toContain('“Add Net cash flow”');
  expect(await list()).toEqual(before);
});

it('offers the viewer’s own dashboards when a command names none', async () => {
  const none = await ask('Ergänze Cashflow');
  expect(none.text).toContain('Sie haben noch kein Dashboard.');
  expect(none.mentions).toEqual([]);
  // Without a dashboard, module names are ordinary requests for other providers.
  for (const prompt of ['Lösche E-Mails', 'Füge Aufgaben hinzu']) {
    expect((await ask(prompt)).beats).toEqual([]);
  }
  await ask(CREATE);
  const [board] = await list();
  const one = await ask('Ergänze Cashflow');
  expect(one.beats.some((beat) => beat.kind === 'open')).toBe(false);
  expect(one.mentions.map((m) => m.id)).toEqual([board.id]);
  expect(one.text).toContain('„Ergänze Netto-Cashflow“');
  expect(await list()).toEqual([board]);
  await ask('Ergänze Cashflow', { history: one.history });
  expect((await list())[0].version).toBe(2);
  await ask('Create dashboard “Sales” with ROI.', { locale: 'en' });
  const two = await ask('Remove ROI', { locale: 'en' });
  expect(two.text).toContain('Which dashboard do you mean?');
  expect(two.mentions).toHaveLength(2);
  expect((await ask('Remove ROI', { history: two.history })).beats).toEqual([]);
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

/**
 * The example day is one connected case: the mail, the channel, the task, the
 * feed and the drafted reply all point at the same customer, and only the
 * Kira world carries it.
 *
 *   bunx vitest run --project demo src/demo/seed/kira-day/kira-day.test.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadDemoDomains } from '../../handlers';
import type {
  AiTurn,
  Beat,
} from '../../handlers/ai-agents-routines-search/ai/provider';
import {
  detectIntent,
  guideAnswer,
  scriptedBeats,
} from '../../handlers/ai-agents-routines-search/ai/scripted';
import { corpus } from '../../handlers/ai-agents-routines-search/shared/corpus';
import { answerApproval } from '../../handlers/channels-calls-notifications/agent-approvals';
import {
  callAgentUserId,
  commsTables,
  viewerId,
} from '../../handlers/channels-calls-notifications/model';
import {
  DOCS_TABLES,
  DOCUMENTS_TABLE,
} from '../../handlers/documents-editors/model';
import { openRoom } from '../../handlers/documents-editors/sync/rooms';
import { compareMessages, emailTables } from '../../handlers/email/model';
import {
  cancelSend,
  encodeBase64Url,
  submitSend,
} from '../../handlers/email/ops';
import { salutation } from '../../handlers/email/scripted';
import { similarTasks } from '../../handlers/tasks-projects-databases/tasks-rest';
import { handleDemoRequest } from '../../runtime/router';
import { setDemoStore } from '../../store/current';
import { ids } from '../../store/ids';
import { DemoStore } from '../../store/store';
import { loadDemoSeeds, seedWorld } from '..';
import {
  dialpadCallId,
  dialpadCallsSince,
} from '../channels-calls-notifications/dialpad';
import type { DemoDocMessage } from '../documents-editors/rows';
import { activateWorldPackById, DEMO_PACK, DEMO_PEOPLE } from '../world';
import { ALPENBLICK_PACK } from '../world/alpenblick';
import { KIRA_PACK } from '../world/kira';
import { kiraDay, mergeByKey } from '.';
import { DAY_ACTIVITY, dayApprovalId, ownApprovalId } from './approval';
import { DAY_CALL } from './call';
import { dayCallPage } from './call-page';
import { DAY_DOCUMENTS } from './document';
import {
  assistantAsks,
  assistantAsksAgain,
  assistantComments,
  assistantSumsUp,
  callEnds,
  dayChannelId,
  endDay,
  startDay,
  technicianAnswers,
  untilAnswered,
} from './story';

const kit = vi.hoisted(() => ({ id: 'kira' }));
vi.mock('../../agent/persona/current', async () => {
  const { housePersonaForKit } = await import('../../agent/persona/persona');
  return { bootHousePersona: () => housePersonaForKit(kit.id) };
});

const store = new DemoStore('de');
const DAY_START = '2000-01-01T00:00:00Z';
const DRAFT_PROMPT = 'Antwort an die Rösterei, Punkt für Punkt';
const STANDING_PROMPT = 'Wie ist der Stand bei der Rösterei?';
const WAITING_PROMPT = 'Wer wartet auf mich?';
/** The channel's messages from before the day begins. */
const BEFORE_TODAY = 3;

function turn(text: string): AiTurn {
  return {
    store,
    viewerId: DEMO_PEOPLE[0]!.userId,
    text,
    intent: detectIntent(text, false),
    locale: 'de',
    now: new Date(),
    mentions: [],
    retrieve: () => [],
  } as unknown as AiTurn;
}

function words(beats: readonly Beat[]): string {
  return beats
    .flatMap((beat) => (beat.kind === 'text' ? [beat.text] : []))
    .join('');
}

function text(prompt: string): string {
  return words(scriptedBeats(turn(prompt)));
}

async function fromGuide(prompt: string): Promise<string> {
  return words((await guideAnswer(turn(prompt))) ?? []);
}

beforeAll(async () => {
  activateWorldPackById(KIRA_PACK.id);
  await Promise.all([loadDemoDomains(), loadDemoSeeds()]);
  setDemoStore(store);
  await store.load({ locale: 'de', version: 1, seed: seedWorld, hooks: [] });
}, 180_000);

const answerDay = (id: string, answer: 'approved' | 'declined') =>
  expect(answerApproval(store, id, viewerId(store), answer)).toBeDefined();

/** Sends the prepared reply of a thread; undone with the id it returns. */
function sendDraft(mail: string): string {
  const threadId = ids.uuid(`email-thread:${mail}`);
  const [draft] = emailTables(store).messages.list(
    (message) => message.threadId === threadId && message.isDraft
  );
  const attemptId = ids.fresh();
  submitSend(store, viewerId(store), {
    attempt: { attemptId, linkId: draft!.linkId },
    message: {
      draftId: draft!.id,
      subject: draft!.subject ?? '',
      to: draft!.to,
      bodyHtml: encodeBase64Url(draft!.bodyHtml ?? ''),
      bodyText: draft!.bodyText,
    },
  });
  return attemptId;
}

type FeedRow = {
  id: string;
  waitingSince?: string;
  draft?: { entityId: string; partId?: string; preview: string };
};

async function feedRow(key: string): Promise<FeedRow | undefined> {
  const response = await handleDemoRequest(
    new Request('https://demo.invalid/scheduled-action/suggestions')
  );
  const feed = (await response.json()) as { suggestions: FeedRow[] };
  const id = ids.uuid(`ai:suggestion:${key}`);
  return feed.suggestions.find((row) => row.id === id);
}

describe('the example day', () => {
  it('belongs to the Kira world alone', () => {
    expect(kiraDay(KIRA_PACK)).toBeDefined();
    expect(kiraDay(ALPENBLICK_PACK)).toBeUndefined();
  });

  it('has no task the app calls a duplicate of another', async () => {
    const taskId = ids.uuid('tpd:task:steinbauer-start');
    const response = await handleDemoRequest(
      new Request(`https://demo.invalid/dss/documents/${taskId}/duplicates`)
    );
    expect(await response.json()).toEqual({ duplicates: [] });
  });

  it.each([
    'Tablet-Frage beantworten, bis 14 Uhr',
    'Answer the tablet question, by 2 pm',
    'Unterlagen für die Schulung, bis Mittwoch',
    'Documents for the training, by Wednesday',
  ])('has no task like the one a viewer is about to add: %s', async (name) => {
    const [title] = name.split(',');
    for (const locale of ['de', 'en'] as const) {
      const world = new DemoStore(locale);
      await world.load({ locale, version: 1, seed: seedWorld, hooks: [] });
      expect(similarTasks(world, name)).toEqual([]);
      expect(similarTasks(world, title!)).toEqual([]);
    }
  });

  it.each(['de', 'en'])(
    'has a picture of its request in the shape of the card frame (%s)',
    (locale) => {
      const request = commsTables(store).activities.get(ids.uuid(DAY_ACTIVITY));
      const file = readFileSync(
        join(
          __dirname,
          `../../assets/documents-editors/freigabe-steinbauer.${locale}.png`
        )
      );
      // A PNG names its size after its signature and the first chunk's head.
      const size = {
        width: file.readUInt32BE(16),
        height: file.readUInt32BE(20),
      };
      expect(request?.payload).toMatchObject({ screenshot: size });
      // `features/agent-requests/components/approval-card.tsx`, on a desktop.
      expect(size.width / size.height).toBeCloseTo(550 / 160, 2);
    }
  );

  it('replaces a seeded row of the same key instead of doubling it', () => {
    const merged = mergeByKey(
      [
        { key: 'a', from: 'base' },
        { key: 'b', from: 'base' },
      ],
      [{ key: 'b', from: 'day' }]
    );
    expect(merged).toEqual([
      { key: 'b', from: 'day' },
      { key: 'a', from: 'base' },
    ]);
  });

  it('has its own call, guide and start list, and no other world has them', () => {
    const call = commsTables(store).calls.get(
      dialpadCallId(ids, 'steinbauer-filialen')
    );
    expect(call?.summary).toContain('Nord, Mitte und Süd');
    expect(call?.summary).not.toContain('+43');

    const guide = ids.uuid('doc:anleitung-kaffeemuehle');
    const document = store.table(DOCUMENTS_TABLE).get(guide);
    expect(document).toMatchObject({ name: 'Kaffeemühle reinigen' });

    const other = dialpadCallsSince(DAY_START, new Date(), ALPENBLICK_PACK);
    const base = other.find(({ key }) => key === 'steinbauer-filialen');
    expect(base?.withoutRoute).toBeUndefined();
  });

  it('dates the call and the comment to the moment they are shown', () => {
    const tooOld = Date.now() - 20 * 60 * 1000;
    const callId = dialpadCallId(ids, DAY_CALL.key);
    const before = commsTables(store).calls.get(callId)!;
    callEnds(store);
    const call = commsTables(store).calls.get(callId)!;
    expect(call.transcript).toEqual(
      before.transcript?.map((line) => ({
        ...line,
        startedAt: expect.any(String),
        endedAt: expect.any(String),
      }))
    );
    expect(Date.parse(call.endedAt!)).toBeLessThan(Date.now());
    expect(Date.parse(call.startedAt)).toBeGreaterThan(tooOld);

    assistantComments(store);
    const comment = store
      .table<DemoDocMessage>(DOCS_TABLES.messages)
      .get(ids.uuid('doc-comment:anleitung-kaffeemuehle:wie-oft'));
    expect(Date.parse(comment!.created_at)).toBeGreaterThan(tooOld);
  });

  it('begins before the decision: the call is not held, and nobody sums it up', () => {
    const callId = dialpadCallId(ids, 'steinbauer-filialen');
    const listed = corpus(store, viewerId(store)).filter(
      ({ kind }) => kind === 'call'
    );
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.map(({ id }) => id)).not.toContain(callId);

    const last = commsTables(store)
      .messages.list(({ parentId }) => parentId === dayChannelId())
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .at(-1);
    expect(last?.content).toContain('Für Punkt 3 brauche ich dich.');
  });

  it('counts the wait from the thread’s last mail', async () => {
    for (const [key, mail, last] of [
      ['reply-steinbauer', 'steinbauer-upgrade', 2],
      ['reply-nordlicht', 'nordlicht-demo', 0],
      ['waiting-talbach', 'sent-talbach-gespraech', 0],
    ] as const) {
      const message = emailTables(store).messages.get(
        ids.uuid(`email-message:${mail}:${last}`)
      );
      expect(message?.internalDateTs).toBeTruthy();
      expect((await feedRow(key))?.waitingSince).toBe(message?.internalDateTs);
    }
  });

  it('lists both sides of the wait, the customer first', () => {
    expect(detectIntent(WAITING_PROMPT, false)).toBe('waiting');
    expect(detectIntent('Wem muss ich noch antworten?', false)).toBe('waiting');
    const [you, them] = text(WAITING_PROMPT).split('Du wartest auf');
    expect(you).toMatch(
      /1\. \*\*Rösterei Steinbauer:\*\*.*Drei Fragen zum Umstieg unserer acht Filialen/
    );
    expect(them).toMatch(/1\. \*\*Gemeindewerke Talbach:\*\*.*Kurzes Gespräch/);
    // Every line opens the mail it is about.
    expect(you?.match(/m-document-mention>\{/g)).toHaveLength(2);
  });

  it('no longer lists who has their answer, until the mail is called back', async () => {
    const steinbauer = sendDraft('steinbauer-upgrade');
    const waiting = text(WAITING_PROMPT);
    expect(waiting).not.toContain('Rösterei Steinbauer:');
    expect(waiting).toContain('1. **Nordlicht Energie:**');
    expect(waiting).toContain('Soll ich mit der ersten Antwort anfangen?');
    expect(await feedRow('reply-steinbauer')).toBeUndefined();
    expect(text(DRAFT_PROMPT)).toMatch(/^Deine Antwort ist abgeschickt: /);

    const nordlicht = sendDraft('nordlicht-demo');
    expect(text(WAITING_PROMPT)).toMatch(
      /\*\*Auf dich warten\*\*\n\nNiemand\./
    );
    expect(text(WAITING_PROMPT)).not.toContain('Soll ich mit der ersten');
    expect(text('Wie ist der Stand bei Nordlicht?')).toContain(
      'Antworten an Frau Carstens sind drin'
    );

    cancelSend(store, steinbauer);
    cancelSend(store, nordlicht);
    expect(text(WAITING_PROMPT)).toContain('1. **Rösterei Steinbauer:**');
    expect(text(DRAFT_PROMPT)).toMatch(/^Der Entwurf liegt in der Mail: /);
    expect(text('Wie ist der Stand bei Nordlicht?')).toContain(
      'zwei Fragen von Frau Carstens. Mein Entwurf liegt bereit.'
    );
  });

  it('says what the team agreed on yesterday, and where', () => {
    const decided = text(WAITING_PROMPT).split('entschieden**')[1];
    expect(decided).toMatch(/^ <m-document-mention>\{[^}]*kunde-steinbauer/);
    expect(decided).toContain('1. **Betreuung:**');
    expect(decided).toContain('2. **Technik:**');
  });

  it('keeps the drafted reply unsent in the customer’s thread', () => {
    expect(detectIntent(DRAFT_PROMPT, false)).toBe('email-draft');
    const answer = text(DRAFT_PROMPT);
    const threadId = /"documentId":"([^"]+)"/.exec(answer)?.[1];
    const messages = emailTables(store)
      .messages.list()
      .filter((message) => message.threadId === threadId)
      .sort(compareMessages);
    expect(messages).toHaveLength(4);
    expect(messages.map((message) => message.isDraft)).toEqual([
      false,
      false,
      false,
      true,
    ]);
    const draft = messages.at(-1);
    expect(draft?.bodyText).toContain('[offen');
    expect(draft?.bodyText).toContain('Hallo Monika,');
    expect(draft?.bodyText).toContain('1. Zugang: Mit ihrer Mailadresse');
    // The person's own name closes it, not the one the seed was written with.
    const [firstName] = DEMO_PEOPLE[0]!.name.split(' ');
    expect(draft?.bodyText).toContain(`Liebe Grüße\n${firstName}`);
  });

  it('says in the feed which draft the assistant wrote, while it is one', async () => {
    const { messages } = emailTables(store);
    const draftId = ids.uuid('email-message:steinbauer-upgrade:3');
    const draft = messages.get(draftId)!;
    expect((await feedRow('reply-steinbauer'))?.draft).toEqual({
      entityType: 'email_thread',
      entityId: draft.threadId,
      partId: draftId,
      preview: draft.snippet,
    });
    expect((await feedRow('reply-nordlicht'))?.draft?.preview).toContain(
      'Dauer: 30 Minuten'
    );
    expect((await feedRow('waiting-talbach'))?.draft?.preview).toContain(
      'Geht sich ein Gespräch diese Woche aus?'
    );

    messages.update(draftId, { isDraft: false });
    expect((await feedRow('reply-steinbauer'))?.draft).toBeUndefined();
    messages.update(draftId, { isDraft: true });
  });

  it('greets the person without guessing a "Frau"', () => {
    const [person] = DEMO_PEOPLE;
    expect(salutation(store, person!.name)).toBe(`Guten Tag ${person!.name}`);
  });

  it('starts the call’s record with the question whether there may be one', () => {
    const [question, answer] = DAY_CALL.lines;
    expect(question).toEqual([
      'me',
      'Darf das Gespräch mitgeschrieben werden?',
      'May this call be written down?',
    ]);
    expect(answer).toEqual(['caller', 'Ja, gern.', 'Yes, of course.']);
    const row = commsTables(store).calls.get(
      dialpadCallId(ids, 'steinbauer-filialen')
    );
    // Both come from the customer, by the same day.
    expect(row?.summary).toContain(
      'Filialliste schicken · Frau Steinbauer, bis Freitag'
    );
    expect(row?.summary).toContain(
      'Ansprechperson je Filiale nennen · Frau Steinbauer, bis Freitag'
    );
  });

  it('marks the agreed record on the call’s page, under a Kira kit only', () => {
    const callId = dialpadCallId(ids, 'steinbauer-filialen');
    expect(dayCallPage(callId)).toEqual({ agreedToRecord: true });
    expect(dayCallPage(ids.uuid('call:other'))).toEqual({
      agreedToRecord: false,
    });
    kit.id = 'fintaro-workspace';
    expect(dayCallPage(callId)).toBeUndefined();
    kit.id = 'kira';
  });

  it('asks for a change of medium weight that stays unsent', () => {
    const asked = commsTables(store).agentApprovals.get(dayApprovalId(ids));
    expect(asked?.details.risk).toBe('medium');
    expect(asked?.details.effect).toMatch(/^Ändern: .*Abschicken müssen Sie/);
  });

  it('says what is agreed only once the person has agreed', () => {
    expect(text(DRAFT_PROMPT)).toContain('offen, das entscheidest du');
    expect(text(STANDING_PROMPT)).toContain(
      '**Offen:** ob drei Filialen anfangen, das entscheidest du.'
    );

    answerDay(dayApprovalId(ids), 'approved');
    expect(text(DRAFT_PROMPT)).toContain(
      '**Start mit drei Filialen:** beantwortet, du hast es freigegeben.'
    );
    expect(text(STANDING_PROMPT)).toContain(
      '**Ausgemacht:** Start mit drei Filialen'
    );

    // Taken back.
    answerDay(dayApprovalId(ids), 'declined');
    expect(text(DRAFT_PROMPT)).toContain(
      '**Start mit drei Filialen:** nicht zugesagt'
    );
    expect(text(STANDING_PROMPT)).toContain(
      '**Offen:** der Start mit drei Filialen. Du hast ihn nicht zugesagt'
    );
    for (const part of ['Ausgemacht:', 'Offen:', 'Noch fragen:']) {
      expect(text(STANDING_PROMPT)).toContain(part);
    }
  });

  it('answers a branch from the guide, and names it', async () => {
    const answer = await fromGuide('Darf das Mahlwerk nass werden?');
    expect(answer).toContain('nie mit Wasser');
    expect(answer).toContain('Kaffeemühle reinigen');
  });

  it('leaves other questions about the grinder to the guide itself', async () => {
    for (const question of [
      'Womit bürsten wir das Mahlwerk aus?',
      'Darf der Behälter der Kaffeemühle mit Wasser gespült werden?',
      'Was tun, wenn die Kaffeemühle klemmt?',
    ]) {
      expect(await fromGuide(question)).toBe('');
    }
  });

  it('answers with the words the guide has at the moment', async () => {
    const question = 'Wie oft reinigen wir die Kaffeemühle?';
    expect(await fromGuide(question)).toContain('Einmal pro Woche');

    const room = await openRoom(ids.uuid('doc:anleitung-kaffeemuehle'), store);
    room.doc.getMap('note').set('text', 'jeden Abend');
    room.doc.commit();
    expect(await fromGuide(question)).toContain('Jeden Abend');
  });

  it('asks in the guide’s margin, where it no longer matches the call', () => {
    const [comment] = DAY_DOCUMENTS[0]!.comments ?? [];
    const personaId = DEMO_PACK.houseAi?.personaId ?? '';
    const asked = store
      .table<DemoDocMessage>(DOCS_TABLES.messages)
      .list()
      .find(({ content }) => content === comment?.text.de);
    expect(asked?.sender_id).toBe(callAgentUserId(personaId));
  });
});

describe('the day as a story', () => {
  const channelId = dayChannelId();
  const said = () =>
    commsTables(store)
      .messages.list(({ parentId }) => parentId === channelId)
      .map(({ content }) => content);
  const asked = () =>
    commsTables(store).agentApprovals.get(dayApprovalId(ids))?.status;

  it('starts with what was there the day before', async () => {
    await startDay(store);
    expect(said()).toHaveLength(BEFORE_TODAY);
    expect(asked()).toBeUndefined();
  });

  it('lets the answer and the request arrive in their turn', () => {
    technicianAnswers(store);
    expect(said().at(-1)).toContain('aktuellen Browser');
    assistantAsks(store);
    expect(said()).toHaveLength(BEFORE_TODAY + 2);
    expect(asked()).toBe('open');
    assistantSumsUp(store);
    expect(said().at(-1)).toContain('Anruf mit der Rösterei');
  });

  it('starts over as often as it is shown', async () => {
    await startDay(store);
    expect(said()).toHaveLength(BEFORE_TODAY);
    expect(asked()).toBeUndefined();
    endDay();
  });

  it('is agreed for a lesson that begins later, and asked anew in the one about it', async () => {
    await untilAnswered(store);
    expect(text(STANDING_PROMPT)).toContain(
      '**Ausgemacht:** Start mit drei Filialen'
    );
    assistantAsks(store);
    expect(asked()).toBe('open');
    expect(text(STANDING_PROMPT)).toContain('das entscheidest du');

    // The second request, for all branches at once.
    answerDay(dayApprovalId(ids), 'approved');
    assistantAsksAgain(store);
    expect(text(STANDING_PROMPT)).toContain('Start mit drei Filialen');
    answerDay(ownApprovalId(ids), 'approved');
    expect(text(STANDING_PROMPT)).toContain(
      '**Ausgemacht:** Start mit allen acht Filialen.'
    );
    expect(text(DRAFT_PROMPT)).toContain(
      '**Start mit allen acht Filialen:** beantwortet'
    );
    endDay();
  });
});

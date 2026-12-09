/** Zweiklang's scripted conversation: the rule table, scripts, list, saving. */
import { describe, expect, it } from 'vitest';
import { ACTIVITY_VIEW, NOTES_VIEW, TODAY_VIEW } from './catalog';
import {
  answerTo,
  assistantMessage,
  CHATS_KEEP,
  filterChats,
  MESSAGES_KEEP,
  newChat,
  REPLY_IDS,
  REPLY_KEYS,
  say,
  seedChats,
  stepsOf,
  TITLE_MAX,
  titleFrom,
  transcriptOf,
  validChats,
} from './chat';

const COUNTS = { tasks: 5, mail: 3, events: 2 };

describe('rule table', () => {
  it.each([
    ['Was steht heute an?', 'today', TODAY_VIEW],
    ['What is on my plate today', 'today', TODAY_VIEW],
    ['Zeig mir meine Aufgaben', 'tasks', 'tasks'],
    ['open tasks please', 'tasks', 'tasks'],
    ['Habe ich neue E-Mails?', 'mail', 'mail'],
    ['any unread mail', 'mail', 'mail'],
    ['Welche Termine habe ich?', 'calendar', 'calendar'],
    ['my calendar this week', 'calendar', 'calendar'],
    ['Lege eine Notiz an', 'notes', NOTES_VIEW],
    ['What changed recently? Show activity', 'activity', ACTIVITY_VIEW],
    ['Wo sind die Verträge?', 'contracts', 'contracts'],
    ['Show my customers', 'customers', 'companies'],
    ['Welche Agenten laufen?', 'agents', 'agents'],
  ])('answers %s with %s', (text, reply, view) => {
    const answer = answerTo(text);
    expect(answer.reply).toBe(reply);
    expect(answer.open?.id).toBe(view);
  });

  it('greets and helps without opening a view', () => {
    expect(answerTo('Hallo!')).toMatchObject({ reply: 'hello', steps: [] });
    expect(answerTo('Hello there').open).toBeUndefined();
    expect(answerTo('Was kannst du?').reply).toBe('help');
  });

  it('falls back for anything else, and for nothing', () => {
    expect(answerTo('qwertz').reply).toBe('fallback');
    expect(answerTo('   ').reply).toBe('fallback');
  });

  it('is deterministic', () => {
    expect(answerTo('Aufgaben')).toEqual(answerTo('Aufgaben'));
  });

  it('has a text key for every reply', () => {
    for (const id of REPLY_IDS)
      expect(REPLY_KEYS[id]).toMatch(/^demoVariants\.zweiklang/);
  });
});

describe('assistant turns', () => {
  it('turns an answer into step rows over the counts', () => {
    const message = assistantMessage('a1', answerTo('Aufgaben'), COUNTS);
    expect(message.steps).toEqual([
      { kind: 'tasks', n: 5 },
      { kind: 'open', view: 'tasks' },
    ]);
    expect(message.opened).toBe('tasks');
    expect(message.counts).toEqual(COUNTS);
  });

  it('keeps no step list for a plain reply', () => {
    expect(stepsOf([], COUNTS, undefined)).toEqual([]);
    expect(
      assistantMessage('a2', answerTo('Hallo'), COUNTS).opened
    ).toBeUndefined();
  });
});

describe('chats', () => {
  it('starts with four scripted chats whose turns follow the counts', () => {
    const chats = seedChats();
    expect(chats).toHaveLength(4);
    const turns = transcriptOf(chats[0], COUNTS);
    expect(turns.map((turn) => turn.role)).toEqual(['user', 'assistant']);
    const mail = transcriptOf(chats[1], { ...COUNTS, mail: 9 });
    const reply = mail[1];
    expect(reply.role === 'assistant' && reply.counts.mail).toBe(9);
  });

  it('greets in an empty chat and shows what was said after the script', () => {
    const empty = newChat('c1', 1);
    expect(transcriptOf(empty, COUNTS)).toHaveLength(1);
    const said = say(chats0(), { id: 'u1', role: 'user', text: 'Hallo' }, 5);
    expect(transcriptOf(said, COUNTS)).toHaveLength(3);
  });

  it('names an unnamed chat after its first message, once', () => {
    const first = say(
      newChat('c1', 1),
      { id: 'u1', role: 'user', text: 'Zeig mir die Aufgaben von heute' },
      2
    );
    expect(first.title).toBe('Zeig mir die Aufgaben von heute');
    const second = say(
      first,
      { id: 'u2', role: 'user', text: 'Und die Mails?' },
      3
    );
    expect(second.title).toBe(first.title);
    expect(second.updated).toBe(3);
  });

  it('shortens a long title with an ellipsis', () => {
    const title = titleFrom(`${'wort '.repeat(30)}\nzweite Zeile`);
    expect(title.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(title.endsWith('…')).toBe(true);
    expect(title).not.toContain('\n');
  });

  it('keeps only the latest messages', () => {
    let chat = newChat('c1', 1);
    for (let index = 0; index < MESSAGES_KEEP + 10; index++)
      chat = say(
        chat,
        { id: `u${index}`, role: 'user', text: `m${index}` },
        index
      );
    expect(chat.messages).toHaveLength(MESSAGES_KEEP);
    expect(chat.messages.at(-1)?.id).toBe(`u${MESSAGES_KEEP + 9}`);
  });
});

describe('searching the list', () => {
  const chats = [
    { ...newChat('a', 1), title: 'Offer for the Berlin office' },
    { ...newChat('b', 5), title: 'Weekly plan' },
    { ...newChat('c', 3), title: 'Misc' },
  ];
  const textOf = (chat: { title?: string }) => ({
    title: chat.title ?? '',
    ask: '',
  });

  it('lists the newest first and filters by title', () => {
    expect(filterChats(chats, '', textOf).map((chat) => chat.id)).toEqual([
      'b',
      'c',
      'a',
    ]);
    expect(
      filterChats(chats, '  BERLIN ', textOf).map((chat) => chat.id)
    ).toEqual(['a']);
    expect(filterChats(chats, 'zzz', textOf)).toEqual([]);
  });
});

describe('saved chats', () => {
  it('keeps what fits and drops the rest', () => {
    const chats = validChats([
      {
        id: 'ok',
        title: 'Plan',
        updated: 4,
        messages: [
          { id: 'u1', role: 'user', text: 'Hallo' },
          { id: 'u2', role: 'user', text: '' },
          {
            id: 'a1',
            role: 'assistant',
            reply: 'today',
            counts: { tasks: 2, mail: -1 },
            steps: [{ kind: 'tasks', n: 2 }, { kind: 'bogus' }],
          },
          { id: 'a2', role: 'assistant', reply: 'not-a-reply' },
          { id: '<bad>', role: 'user', text: 'x' },
        ],
      },
      { id: 'ok', messages: [] },
      { id: '<bad>', messages: [] },
      'x',
    ]);
    expect(chats).toHaveLength(1);
    const [chat] = chats;
    expect(chat.messages.map((message) => message.id)).toEqual(['u1', 'a1']);
    const reply = chat.messages[1];
    expect(reply.role === 'assistant' && reply.counts).toEqual({
      tasks: 2,
      mail: 0,
      events: 0,
    });
    expect(reply.role === 'assistant' && reply.steps).toEqual([
      { kind: 'tasks', n: 2 },
    ]);
  });

  it('caps the number of chats and ignores a broken value', () => {
    const many = Array.from({ length: CHATS_KEEP + 5 }, (_, index) => ({
      id: `c${index}`,
      messages: [],
    }));
    expect(validChats(many)).toHaveLength(CHATS_KEEP);
    expect(validChats('x')).toEqual([]);
  });
});

function chats0() {
  return seedChats()[0];
}

/**
 * The mail composer adapter against a stand-in composer (an address input, a
 * subject input and a Lexical body) and a real demo store: fields are set the
 * way the browser does, a committed address starts the next one empty, a
 * phone writes the subject at `field-done`, and a next run removes the draft
 * the composer autosaved.
 */
import { createEditor, type LexicalEditor } from 'lexical';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { emailTables } from '../../../../handlers/email/model';
import { saveDraft } from '../../../../handlers/email/ops';
import { ids } from '../../../../store/ids';
import type { AgentSpec, LiveFileRef } from '../../../types';
import {
  createEmailComposeAdapter,
  editedText,
  MAIL_BODY,
  MAIL_SUBJECT,
  MAIL_TO,
  purgeSceneDrafts,
  recipientFieldText,
  registerEmailSceneSubjects,
  setFieldValue,
} from './email-compose';
import { composerText } from './lexical-compose';
import {
  freshWorld,
  loadWorldCode,
  type TestWorld,
  WORLD_LOAD_TIMEOUT_MS,
} from './test-world';

const FILE: LiveFileRef = {
  id: ids.uuid('live-edit:test-email'),
  fileType: 'email',
  name: { de: 'Antwort', en: 'Reply' },
  created: true,
  route: () => '/mail/new',
};
const ELIAS: AgentSpec = {
  id: 'elias',
  name: 'Elias',
  color: 'teal',
  role: 'writer',
};
const SUBJECT = 'Re: Test subject';
registerEmailSceneSubjects(FILE.id, [SUBJECT]);

let world: TestWorld;
let to: HTMLInputElement;
let subject: HTMLInputElement;
let bodyRoot: HTMLElement;
let editor: LexicalEditor;
const inputs: string[] = [];

// The world's seeds and a fresh store are slow on a busy machine.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

beforeAll(loadWorldCode, WORLD_LOAD_TIMEOUT_MS);

beforeEach(async () => {
  world = await freshWorld('en');
  inputs.length = 0;
  to = document.createElement('input');
  subject = document.createElement('input');
  to.addEventListener('input', () => inputs.push(`to:${to.value}`));
  subject.addEventListener('input', () =>
    inputs.push(`subject:${subject.value}`)
  );
  bodyRoot = document.createElement('div');
  editor = createEditor({
    onError: (error) => {
      throw error;
    },
  });
  editor.setRootElement(bodyRoot);
  (bodyRoot as unknown as { __lexicalEditor: LexicalEditor }).__lexicalEditor =
    editor;
});

function adapter() {
  return createEmailComposeAdapter({
    store: () => world.store,
    to: () => to,
    subject: () => subject,
    body: () => bodyRoot,
  });
}

const insert = (target: string, text: string) => ({
  kind: 'insert',
  target,
  text,
});
const remove = (target: string, count: number) => ({
  kind: 'delete',
  target,
  count,
});

describe('pure helpers', () => {
  it('knows when an address is committed', () => {
    expect(recipientFieldText('a@b.example,').committed).toBe(true);
    expect(recipientFieldText('a@b.example; ').committed).toBe(true);
    expect(recipientFieldText('a@b.exa').committed).toBe(false);
  });

  it('edits a text at its end', () => {
    expect(editedText('Hall', insert(MAIL_SUBJECT, 'o'))).toBe('Hallo');
    expect(editedText('Hallo', remove(MAIL_SUBJECT, 2))).toBe('Hal');
    expect(editedText('Hallo', remove(MAIL_SUBJECT, 99))).toBe('');
    expect(editedText('Hallo', { kind: 'other' })).toBe('Hallo');
  });

  it('sets a value through the native setter and tells the page', () => {
    const seen: string[] = [];
    const field = document.createElement('textarea');
    field.addEventListener('input', () => seen.push(field.value));
    setFieldValue(field, 'abc');
    expect(field.value).toBe('abc');
    expect(seen).toEqual(['abc']);
  });
});

describe('apply on desktop', () => {
  it('types the subject into its field as it goes', async () => {
    const mail = adapter();
    await mail.prepare(FILE, world.env);
    await mail.apply(insert(MAIL_SUBJECT, 'Re: '), ELIAS, world.env);
    await mail.apply(insert(MAIL_SUBJECT, 'Hi'), ELIAS, world.env);
    await mail.apply(remove(MAIL_SUBJECT, 1), ELIAS, world.env);
    expect(subject.value).toBe('Re: H');
    expect(inputs).toEqual(['subject:Re: ', 'subject:Re: Hi', 'subject:Re: H']);
  });

  it('starts the next address empty once one is committed', async () => {
    const mail = adapter();
    await mail.prepare(FILE, world.env);
    await mail.apply(insert(MAIL_TO, 'a@b.example,'), ELIAS, world.env);
    expect(to.value).toBe('a@b.example,');
    await mail.apply(insert(MAIL_TO, 'c'), ELIAS, world.env);
    expect(to.value).toBe('c');
  });

  it('appends the body to the composer and trims a slip', async () => {
    const mail = adapter();
    await mail.prepare(FILE, world.env);
    await mail.apply(
      insert(MAIL_BODY, 'Guten Tag,\n\nDanke'),
      ELIAS,
      world.env
    );
    await mail.apply(remove(MAIL_BODY, 2), ELIAS, world.env);
    expect(composerText(editor)).toBe('Guten Tag,\n\nDan');
  });

  it('rejects an op or a target it does not know', async () => {
    const mail = adapter();
    await mail.prepare(FILE, world.env);
    await expect(
      mail.apply({ kind: 'nope' }, ELIAS, world.env)
    ).rejects.toThrow(/unknown op/);
    await expect(
      mail.apply(insert('mail:cc', 'x'), ELIAS, world.env)
    ).rejects.toThrow(/unknown target/);
  });

  it('shows a box on a field and a caret in the body, and hides them on finish', async () => {
    const mail = adapter();
    await mail.prepare(FILE, world.env);
    await mail.apply(insert(MAIL_SUBJECT, 'x'), ELIAS, world.env);
    expect(world.overlay.list()[0]?.anchor.kind).toBe('box');
    await mail.apply(insert(MAIL_BODY, 'x'), ELIAS, world.env);
    expect(world.overlay.list()[0]?.anchor.kind).toBe('caret');
    mail.finish(FILE, world.env);
    expect(world.overlay.list()).toHaveLength(0);
  });
});

describe('apply on a phone', () => {
  it('leaves the address field at field-done so its suggestions close', async () => {
    const mail = adapter();
    await mail.prepare(FILE, world.env);
    document.body.append(to);
    to.focus();
    expect(document.activeElement).toBe(to);
    await mail.apply(
      { kind: 'field-done', target: MAIL_TO },
      ELIAS,
      world.env
    );
    expect(document.activeElement).not.toBe(to);
    to.remove();
  });

  it('writes the subject once, at field-done', async () => {
    const touch = await freshWorld('en', { touch: true });
    const mail = adapter();
    await mail.prepare(FILE, touch.env);
    await mail.apply(insert(MAIL_SUBJECT, 'Re: Test'), ELIAS, touch.env);
    expect(subject.value).toBe('');
    await mail.apply(
      { kind: 'field-done', target: MAIL_SUBJECT },
      ELIAS,
      touch.env
    );
    expect(subject.value).toBe('Re: Test');
    expect(inputs).toEqual(['subject:Re: Test']);
  });
});

describe('purgeSceneDrafts', () => {
  function makeDraft(draftSubject: string) {
    const viewer = world.store.session.userId as string;
    return saveDraft(world.store, viewer, {
      draftId: ids.fresh(),
      subject: draftSubject,
      bodyText: 'Text',
      bodyHtml: null,
    });
  }

  it('removes the scene drafts with their threads and leaves the rest', () => {
    const mine = makeDraft(SUBJECT);
    const other = makeDraft('Something else');
    const tables = emailTables(world.store);
    expect(purgeSceneDrafts(world.store, [SUBJECT])).toBe(1);
    expect(tables.messages.get(mine.draft.id)).toBeUndefined();
    expect(tables.threads.get(mine.thread.id)).toBeUndefined();
    expect(tables.messages.get(other.draft.id)).toBeDefined();
    expect(purgeSceneDrafts(world.store, [SUBJECT])).toBe(0);
  });

  it('is what prepare and reset do for the scene file', async () => {
    const mail = adapter();
    makeDraft(SUBJECT);
    await mail.prepare(FILE, world.env);
    expect(
      emailTables(world.store).messages.list((m) => m.subject === SUBJECT)
    ).toHaveLength(0);
    makeDraft(SUBJECT);
    await mail.reset(FILE, world.env);
    expect(
      emailTables(world.store).messages.list((m) => m.subject === SUBJECT)
    ).toHaveLength(0);
  });
});

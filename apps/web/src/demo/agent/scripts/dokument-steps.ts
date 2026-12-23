/**
 * The steps that write into a document of Drive through the app's own
 * editor and discussion. The chapter "dokumente" and the command "open
 * document" share the lookup; the editor steps are the pattern for typing
 * into a Lexical editor at a place the visitor chooses.
 */
import {
  type DemoDocumentRow,
  DOCUMENTS_TABLE,
} from '../../handlers/documents-editors/model';
import {
  type AgentStep,
  assert,
  type CallContext,
  call,
  click,
  navigate,
  press,
  type ScriptContext,
  type,
  waitFor,
} from '../core/script';
import { byData, byRole, byText, type TargetSpec } from '../core/target';

/** The document editor. */
export const EDITOR: TargetSpec = byRole(
  'textbox',
  /document content|dokumentinhalt/i
);

const ASIDE = byData('view-shell-aside');

/** Drive's address keys that say where and how it lists, not what it hides. */
const DRIVE_LISTING_KEYS = new Set(['scope', 'sort', 'commentId']);

/**
 * Whether a Drive on screen lists through a filter (`s0.drive.type=form`
 * in the address): a Type entry of the opt-in `drive-types` part leaves one
 * behind, and the rows the agent looks for can be missing under it.
 */
export function driveFiltered(hash: string = location.hash): boolean {
  const query = hash.split('?')[1] ?? '';
  for (const key of new URLSearchParams(query).keys()) {
    const field = /^s\d+\.drive\.(.+)$/.exec(key)?.[1];
    if (field && !DRIVE_LISTING_KEYS.has(field)) return true;
  }
  return false;
}

/** Drive at its top level without a filter, when only the address can do it. */
export function clearDriveFilterStep(): AgentStep {
  return call(
    () => {
      if (driveFiltered()) location.hash = '#/drive';
    },
    { label: 'Drive lists without a filter' }
  );
}

/**
 * Opens Drive at its top level. The rail's entry (on a phone: "Files" in
 * the dock's More sheet) leads to `/documents`, which the app redirects to
 * where Drive was left (a folder, an open document), so `openArea` cannot
 * wait for its route and "My Drive" leads back to the top: in the sidebar
 * on desktop, in the folder's path on a phone.
 */
export function openDriveSteps(context: ScriptContext): AgentStep[] {
  const { t } = context;
  const entry = byData('sidebar-next-item', 'documents');
  const more = byRole('button', t('mobile.moreViews'));
  const files = byRole('button', t('nav.files'), {
    within: byRole('dialog', t('mobile.moreViews')),
  });
  const top = context.touch
    ? byRole('button', t('drive.myDrive'))
    : byRole('button', t('drive.myDrive'), { within: ASIDE });
  const atTop = /^\/drive$/;

  const open = async (screen: CallContext) => {
    // A filtered Drive (a Type entry of `drive-types`) is left through its
    // entry, which opens Drive without the filter while that part shows.
    if (screen.route().startsWith('/drive') && !driveFiltered()) return;
    if (!context.touch && screen.find(entry)) {
      return screen.perform(click(entry));
    }
    if (context.touch && screen.find(more)) {
      await screen.perform(click(more, { label: 'open the other views' }));
      try {
        return await screen.perform(
          click(files, { label: 'open Drive', timeoutMs: 4000 })
        );
      } catch {
        // The visitor took Files out of the sheet: the address leads there.
        await screen.perform(press('Escape'));
      }
    }
    await screen.perform(navigate('/drive'));
  };

  return [
    call(open, { label: 'open Drive' }),
    waitFor({ route: /^\/drive/, idle: true }),
    clearDriveFilterStep(),
    waitFor({ route: /^\/drive/, idle: true }),
    click(top, {
      label: 'go to the top of Drive',
      when: (screen) =>
        !atTop.test(screen.route()) && Boolean(screen.find(top)),
    }),
    call(
      (screen) => {
        // Without the sidebar (it can be hidden) the address leads there.
        if (!atTop.test(screen.route())) location.hash = '#/drive';
      },
      { label: 'Drive shows its top level' }
    ),
    waitFor({ route: atTop, idle: true }),
  ];
}

/** The written documents of the world: what "open the document …" can name. */
export function writtenDocuments(context: ScriptContext): DemoDocumentRow[] {
  return context.store
    .table<DemoDocumentRow>(DOCUMENTS_TABLE)
    .list((row) => row.fileType === 'md' && !row.subType && !row.deletedAt);
}

/** The document with exactly this name in the visitor's world. */
export function documentNamed(
  context: ScriptContext,
  name: string
): DemoDocumentRow | undefined {
  return writtenDocuments(context).find((row) => row.name === name);
}

/** Where a document opens: inside Drive on desktop, alone on a phone. */
export function documentRoute(context: ScriptContext, id: string): string {
  return context.touch ? `/md/${id}` : `/drive/md/${id}`;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * An entry of Drive's list, by what it is called: a row of the table on
 * desktop, a button that starts with the name on a phone.
 */
export function driveRow(context: ScriptContext, name: string): TargetSpec {
  return context.touch
    ? byRole('button', new RegExp(`^${escapeRegExp(name)}`), { nth: 0 })
    : byRole('row', name, { contains: true });
}

/** How long the editor takes to read a selection made in the page. */
const SELECTION_MS = 80;

/**
 * Starts a new block behind the last one of the document, as the End key
 * and Enter would: the caret goes behind the last character, the editor
 * reads it on the next task, and the editor is told "new paragraph" the way
 * the browser tells it (the next item when the document ends with a
 * checklist). A synthetic Enter key is not enough: on phones the editor
 * leaves the key to the browser, which ignores an untrusted one.
 */
export function newLineAtEndSteps(): AgentStep[] {
  return [
    call(
      async (screen) => {
        const editor = screen.find(EDITOR);
        if (!(editor instanceof HTMLElement)) {
          throw new Error('the editor is not on screen');
        }
        editor.focus();
        const selection = window.getSelection();
        // The editor's own text only: a checklist's counter is not content.
        const last = [
          ...editor.querySelectorAll('[data-lexical-text="true"]'),
        ].at(-1)?.lastChild;
        if (last) {
          selection?.collapse(last, last.textContent?.length ?? 0);
        } else {
          selection?.selectAllChildren(editor);
          selection?.collapseToEnd();
        }
        await new Promise((resolve) => setTimeout(resolve, SELECTION_MS));
        editor.dispatchEvent(
          new InputEvent('beforeinput', {
            inputType: 'insertParagraph',
            bubbles: true,
            cancelable: true,
          })
        );
        await new Promise((resolve) => setTimeout(resolve, SELECTION_MS));
      },
      { label: 'start a new line at the end of the document' }
    ),
  ];
}

/** Whether the last line of the document on screen is this text. */
function lastLineIs(screen: CallContext, text: string): boolean {
  const editor = screen.find(EDITOR);
  if (!(editor instanceof HTMLElement)) return false;
  return editor.innerText.trimEnd().split('\n').at(-1)?.trim() === text;
}

/**
 * Appends a line behind the last block of the document and checks that it
 * is the document's last line.
 */
export function appendLineSteps(text: string): AgentStep[] {
  return [
    click(EDITOR, { label: 'click into the document' }),
    ...newLineAtEndSteps(),
    type(text, { label: 'write the line' }),
    assert({
      check: (screen) => lastLineIs(screen, text),
      message: 'the new line at the end of the document',
      retries: 2,
    }),
  ];
}

/** The run of text of the document on screen that holds `text`. */
function textRun(screen: CallContext, text: string): Node | undefined {
  const editor = screen.find(EDITOR);
  if (!(editor instanceof HTMLElement)) return undefined;
  const runs = [...editor.querySelectorAll('[data-lexical-text="true"]')];
  return (
    runs.find((run) => run.textContent?.includes(text))?.firstChild ?? undefined
  );
}

/**
 * Puts `to` in the place of `from`, as selecting it and typing would. A
 * comment that marks exactly these words keeps marking them. A document that
 * already says `to` (a second run) stays as it is.
 */
export function replaceTextSteps(from: string, to: string): AgentStep[] {
  return [
    call(
      async (screen) => {
        const run = textRun(screen, from);
        if (!run) {
          if (textRun(screen, to)) return;
          throw new Error(`"${from}" is not in the document`);
        }
        const editor = screen.find(EDITOR);
        if (editor instanceof HTMLElement) editor.focus();
        // An editor puts its own caret in as it takes the focus.
        await new Promise((resolve) => setTimeout(resolve, SELECTION_MS));
        const start = run.textContent?.indexOf(from) ?? 0;
        const selection = window.getSelection();
        selection?.setBaseAndExtent(run, start, run, start + from.length);
        await new Promise((resolve) => setTimeout(resolve, SELECTION_MS));
        if (selection?.toString() !== from) {
          throw new Error(`"${from}" could not be selected`);
        }
        await screen.perform(type(to, { label: 'write over it' }));
      },
      { label: 'write over the old words' }
    ),
    assert({
      check: (screen) => Boolean(textRun(screen, to)) && !textRun(screen, from),
      message: 'the new words in place of the old ones',
      retries: 2,
    }),
  ];
}

/**
 * Writes one message into the discussion under the document and sends it.
 * A phone shows the composer collapsed until it is tapped, and sends with
 * its button (Enter starts a new line there).
 */
export function discussSteps(
  context: ScriptContext,
  message: string
): AgentStep[] {
  const composer = byRole('textbox', context.t('common.addToDiscussion'));
  const collapsed = byRole('button', context.t('common.addToDiscussion'));
  // The send button's name is not translated in the app.
  const send = byRole('button', /^(send message|nachricht senden)$/i);
  return [
    click(collapsed, {
      label: 'open the discussion',
      when: (screen) =>
        !screen.find(composer) && Boolean(screen.find(collapsed)),
    }),
    type(message, { target: composer, label: 'write the comment' }),
    context.touch
      ? click(send, { label: 'send the comment' })
      : press('Enter', { target: composer, label: 'send the comment' }),
    waitFor({ idle: true }),
    // Typed text also shows in the composer: the sent message is outside it.
    assert({
      check: (screen) => {
        const sent = screen.find(byText(message, { contains: true }));
        return Boolean(sent && !sent.closest('[contenteditable="true"]'));
      },
      message: 'the sent comment under the document',
      retries: 3,
    }),
  ];
}

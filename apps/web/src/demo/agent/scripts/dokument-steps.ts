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
  call,
  click,
  navigate,
  type ScriptContext,
  press,
  type,
  waitFor,
} from '../core/script';
import { byData, byRole, byText, type TargetSpec } from '../core/target';

/** The document editor's aria-label is not translated in the app. */
export const EDITOR: TargetSpec = byRole(
  'textbox',
  /document content|dokumentinhalt/i
);

const ASIDE = byData('view-shell-aside');

/**
 * Opens Drive at its top level. The rail's entry leads to `/documents`,
 * which the app redirects to where Drive was left (a folder, an open
 * document), so `openArea` cannot wait for its route and "My Drive" in the
 * sidebar leads back to the top.
 */
export function openDriveSteps(context: ScriptContext): AgentStep[] {
  const entry = byData('sidebar-next-item', 'documents');
  const top = byRole('button', context.t('drive.myDrive'), { within: ASIDE });
  const atTop = /^\/drive$/;
  return [
    call(
      async (screen) => {
        if (screen.route().startsWith('/drive')) return;
        if (screen.find(entry)) return screen.perform(click(entry));
        await screen.perform(navigate('/drive'));
      },
      { label: 'open Drive' }
    ),
    waitFor({ route: /^\/drive/, idle: true }),
    click(top, {
      label: 'go to the top of Drive',
      when: (screen) => !atTop.test(screen.route()) && Boolean(screen.find(top)),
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

/** A row of Drive's list, by what it is called. */
export function driveRow(name: string): TargetSpec {
  return byRole('row', name, { contains: true });
}

/**
 * Puts the caret behind the last character of the editor, as a click below
 * the text would. The editor reads the new selection like one the visitor made.
 */
export function caretAtEndSteps(): AgentStep[] {
  return [
    call(
      (screen) => {
        const editor = screen.find(EDITOR);
        if (!(editor instanceof HTMLElement)) {
          throw new Error('the editor is not on screen');
        }
        editor.focus();
        const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
        let last: Node | undefined;
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node.textContent) last = node;
        }
        const range = document.createRange();
        if (last) range.setStart(last, last.textContent?.length ?? 0);
        else range.selectNodeContents(editor);
        range.collapse(true);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      },
      { label: 'put the caret at the end of the document' }
    ),
  ];
}

/**
 * Appends a line behind the last block of the document: the caret goes to
 * the end, Enter starts a new block (the next item of a checklist), and the
 * text is typed.
 */
export function appendLineSteps(text: string): AgentStep[] {
  return [
    click(EDITOR, { label: 'click into the document' }),
    ...caretAtEndSteps(),
    press('Enter', { target: EDITOR }),
    type(text),
    assert({
      target: byText(text, { within: EDITOR, contains: true }),
      message: 'the new line in the document',
    }),
  ];
}

/** Writes one message into the discussion under the document and sends it. */
export function discussSteps(
  context: ScriptContext,
  message: string
): AgentStep[] {
  const composer = byRole('textbox', context.t('common.addToDiscussion'));
  return [
    type(message, { target: composer, label: 'write the comment' }),
    press('Enter', { target: composer }),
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

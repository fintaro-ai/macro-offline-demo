/**
 * Chapter "Dokumente": open a document through Drive, add a next step to it
 * with the editor and leave a comment in its discussion. The pattern for
 * chapters that write into a document.
 */
import { DOCS_TABLES } from '../../handlers/documents-editors/model';
import {
  type AgentChapter,
  type AgentScene,
  assert,
  type CallContext,
  click,
  explainSteps,
  moveTo,
  navigate,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byRole, byText } from '../core/target';
import { highlight, recap } from '../fx/steps';
import {
  appendLineSteps,
  discussSteps,
  documentNamed,
  documentRoute,
  driveRow,
  EDITOR,
  openDriveSteps,
} from './dokument-steps';
import { replayOf } from './replay';

/** A message of a document's discussion, as far as the chapter reads it. */
type DiscussionMessage = {
  id: string;
  documentId: string;
  content: string;
  deleted_at?: string | null;
};

/** Whether the document on screen already says `text`. */
export function documentSays(screen: CallContext, text: string): boolean {
  const editor = screen.find(EDITOR);
  return editor instanceof HTMLElement && editor.innerText.includes(text);
}

/** Whether the document's discussion holds a message that says `text`. */
export function discussionSays(
  context: ScriptContext,
  documentId: string,
  text: string
): boolean {
  return context.store
    .table<DiscussionMessage>(DOCS_TABLES.messages)
    .list()
    .some(
      (message) =>
        message.documentId === documentId &&
        !message.deleted_at &&
        message.content.includes(text)
    );
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const folder = context.text({
    de: 'Notizen & Entwürfe',
    en: 'Notes & drafts',
  });
  const name = context.text({
    de: 'Ideen-Backlog 2027',
    en: 'Ideas backlog 2027',
  });
  const step = context.text({
    de: 'Kunden-Check-in nach 90 Tagen als feste Routine prüfen',
    en: 'Review a customer check-in after 90 days as a standing routine',
  });
  const comment = context.text({
    de: 'Bitte bis Freitag Rückmeldung zu dieser Idee, danke!',
    en: 'Please send feedback on this idea by Friday, thanks!',
  });
  const document = documentNamed(context, name);
  if (!document) return [];

  const route = documentRoute(context, document.id);
  const open = [navigate(route), waitFor({ target: EDITOR })];
  // A replay shows the line and the comment of the earlier run instead of
  // writing them twice. The line is read from the open document itself.
  const written = replayOf((screen) => documentSays(screen, step));
  const commented = replayOf((screen) =>
    discussionSays(screen, document.id, comment)
  );

  return [
    scene('open', t('demo.agentDocsSceneOpen'), [
      say(t('demo.agentDocsIntro')),
      ...openDriveSteps(context),
      moveTo(driveRow(context, folder)),
      click(driveRow(context, folder), { label: `open the folder ${folder}` }),
      waitFor({ route: /^\/drive\/folder\//, idle: true }),
      say(t('demo.agentDocsFolder')),
      click(driveRow(context, name), { label: `open ${name}` }),
      waitFor({ route: /\/md\//, idle: true }),
      waitFor({ target: EDITOR }),
      say(t('demo.agentDocsOpened', { name })),
    ]),
    scene('write', t('demo.agentDocsSceneWrite'), [
      ...open,
      // The document's text arrives after its editor.
      waitFor({ idle: true }),
      written.look,
      ...written.first([
        say(t('demo.agentDocsWrite')),
        ...explainSteps(appendLineSteps(step), {
          'click into the document': t('demo.agentCalloutDocsClick'),
          'write the line': t('demo.agentCalloutDocsWrite'),
        }),
        highlight(byText(step, { within: EDITOR, contains: true })),
        recap(t('demo.agentDocsRecapStep', { name })),
      ]),
      ...written.again([
        moveTo(byText(step, { within: EDITOR, contains: true }), {
          label: 'point at the earlier line',
          onFail: 'skip',
        }),
        say(t('demo.agentDocsWriteAgain')),
        recap(t('demo.agentReplayRecap', { item: name })),
      ]),
      say(t('demo.agentDocsWritten')),
    ]),
    scene('comment', t('demo.agentDocsSceneComment'), [
      ...open,
      commented.look,
      ...commented.first([
        say(t('demo.agentDocsComment')),
        ...explainSteps(discussSteps(context, comment), {
          'send the comment': t('demo.agentCalloutDocsComment'),
        }),
        highlight(byText(comment, { contains: true })),
        recap(t('demo.agentDocsRecapComment', { name })),
      ]),
      ...commented.again([
        moveTo(byText(comment, { contains: true }), {
          label: 'point at the earlier comment',
          onFail: 'skip',
        }),
        say(t('demo.agentDocsCommentAgain')),
      ]),
      assert({
        // A phone collapses the composer to a button once the comment is sent.
        target: byRole(
          context.touch ? 'button' : 'textbox',
          t('common.addToDiscussion')
        ),
        message: 'the discussion under the document',
      }),
      say(t('demo.agentDocsCommented')),
    ]),
  ];
}

export const DOCUMENTS_CHAPTER: AgentChapter = {
  id: 'dokumente',
  titleKey: 'demo.agentChapterDocsTitle',
  summaryKey: 'demo.agentChapterDocsSummary',
  touch: true,
  names: ['dokument*', 'documents', 'document', 'kommentar*', 'comments'],
  build,
};

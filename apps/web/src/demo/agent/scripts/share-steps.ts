/**
 * The steps that share the document on screen with a channel through the
 * app's own Share dialog. The chapter "team-und-freigaben" and the command
 * "share document" share them.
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
  type,
  waitFor,
} from '../core/script';
import { byData, byRole } from '../core/target';

/** The written documents of the demo world a visitor can share. */
export function shareableDocuments(context: ScriptContext): DemoDocumentRow[] {
  return context.store
    .table<DemoDocumentRow>(DOCUMENTS_TABLE)
    .list((row) => row.fileType === 'md' && !row.subType && !row.deletedAt);
}

/**
 * Opens a document: from the sidebar when it is a favourite there, by its
 * address otherwise.
 */
export function openDocumentSteps(document: {
  id: string;
  name: string;
}): AgentStep[] {
  const route = `/drive/md/${document.id}`;
  const favourite = byRole('button', document.name, { nth: 0 });

  return [
    call(
      async (screen) => {
        if (screen.route() === route) return;
        if (!screen.find(favourite)) return screen.perform(navigate(route));
        await screen.perform(
          click(favourite, { label: `open ${document.name}` })
        );
      },
      { label: `open ${document.name}` }
    ),
    waitFor({ route, idle: true }),
  ];
}

/**
 * The header's Share button, the dialog and its field are not translated in
 * the app; the dialog's title starts with "Share:".
 */
const SHARE = byRole('button', /^(Share|Teilen|Freigeben)$/, { nth: 0 });
const DIALOG = byRole('dialog', /^(Share|Teilen|Freigeben):/);
const RECIPIENT = byRole('combobox', undefined, { within: DIALOG });
const SUBMIT = byRole('button', /^(Share|Teilen|Freigeben)/, {
  within: DIALOG,
  nth: 0,
});

/** Opens Share, picks the channel and shares; ends on the app's notice. */
export function shareWithChannelSteps(
  channel: string,
  narrate: { recipient?: AgentStep; share?: AgentStep } = {}
): AgentStep[] {
  const option = byRole('option', channel, { contains: true, nth: 0 });

  return [
    click(SHARE, { label: 'open Share' }),
    waitFor({ target: RECIPIENT }),
    ...(narrate.recipient ? [narrate.recipient] : []),
    type(channel, { target: RECIPIENT }),
    click(option, { label: `pick ${channel}` }),
    waitFor({ gone: option }),
    ...(narrate.share ? [narrate.share] : []),
    click(SUBMIT, { label: 'share' }),
    waitFor({ gone: DIALOG, idle: true }),
    assert({
      target: byData('macro-toast'),
      message: 'the notice that the document was shared',
    }),
  ];
}

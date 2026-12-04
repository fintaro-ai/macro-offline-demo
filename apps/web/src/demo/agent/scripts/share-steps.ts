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
  press,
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
const TITLE = byRole('heading', /^(Share|Teilen|Freigeben):/, {
  within: DIALOG,
});
const RECIPIENT = byRole('combobox', undefined, { within: DIALOG });
const SUGGESTIONS = byRole('listbox');
const SUBMIT = byRole('button', /^(Share|Teilen|Freigeben)/, {
  within: DIALOG,
  nth: 0,
});
/** The dialog's Share button takes no press until a recipient is chosen. */
const SUBMIT_BLOCKED = byData('disabled', undefined, { within: DIALOG });

const CLOSE_WAIT_MS = 3000;

/**
 * The suggestions close when a recipient is picked, but can open again for
 * the next one and then cover the Share button: a press beside the field
 * closes them, Escape in the field if that did not.
 */
function closeSuggestions(): AgentStep {
  const gone = waitFor({ gone: SUGGESTIONS, timeoutMs: CLOSE_WAIT_MS });

  return call(
    async (screen) => {
      if (!screen.find(SUGGESTIONS)) return;
      await screen.perform(click(TITLE, { label: 'close the suggestions' }));
      try {
        await screen.perform(gone);
        return;
      } catch {
        // Still open: the field closes its list on Escape.
      }
      await screen.perform(press('Escape', { target: RECIPIENT }));
      await screen.perform(gone);
    },
    { label: 'close the suggestions' }
  );
}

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
    waitFor({ gone: SUBMIT_BLOCKED, label: `${channel} is chosen` }),
    closeSuggestions(),
    ...(narrate.share ? [narrate.share] : []),
    click(SUBMIT, { label: 'share' }),
    waitFor({ gone: DIALOG, idle: true }),
    assert({
      target: byData('macro-toast'),
      message: 'the notice that the document was shared',
    }),
  ];
}

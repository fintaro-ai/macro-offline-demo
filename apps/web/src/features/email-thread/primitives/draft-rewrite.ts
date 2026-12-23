import { type Accessor, createSignal, onCleanup } from 'solid-js';
import type {
  DraftReplyState,
  EmailThreadDraftReply,
} from '../context/email-thread-view-context';
import type { ReplyEditor } from './reply-editor';

/**
 * Rewrites the open composer's text in place. The text goes out as it stands,
 * unsaved edits included, and comes back whole; the composer saves it as any
 * other edit. Recipients and attachments are not touched.
 */
export function createDraftRewrite(options: {
  capability: EmailThreadDraftReply | undefined;
  draftId: Accessor<string | undefined>;
  editor: Accessor<ReplyEditor | undefined>;
  /** The composer stays mounted from here on, whatever the thread reads. */
  onStart: () => void;
}) {
  const [state, setState] = createSignal<DraftReplyState>({ phase: 'closed' });
  const writing = () => state().phase === 'writing';
  let mounted = true;
  onCleanup(() => {
    mounted = false;
  });

  const submit = async (instruction: string) => {
    const { capability } = options;
    const editor = options.editor();
    if (!capability || !editor || editor.disabled()) return;
    if (capability.offline() || capability.writing() || writing()) return;

    const draftId = options.draftId();
    const text = editor.text();
    setState({ phase: 'writing', instruction });
    const written = await capability.rewrite(instruction, text);
    if (!mounted) return;

    // The answer only fits the text it was written from.
    const unchanged =
      draftId === options.draftId() &&
      editor === options.editor() &&
      !editor.disabled() &&
      text === editor.text();
    if (written === undefined || !unchanged) {
      setState({ phase: 'error', instruction });
      return;
    }
    setState({ phase: 'closed' });
    editor.replace(written);
    editor.focus();
  };

  return {
    state,
    writing,
    open: () => {
      if (options.editor()?.disabled()) return;
      options.onStart();
      setState({ phase: 'editing', instruction: '' });
    },
    cancel: () => {
      setState({ phase: 'closed' });
      options.editor()?.focus();
    },
    submit,
  };
}

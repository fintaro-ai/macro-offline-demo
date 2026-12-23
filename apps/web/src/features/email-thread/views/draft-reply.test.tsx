import { fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { $getRoot, type LexicalEditor } from 'lexical';
import { createSignal, type JSX, onMount } from 'solid-js';
import { beforeEach, expect, it, vi } from 'vitest';
import { createComposeContext } from '../../email-compose/tests/capabilities';
import {
  createEmailEditor,
  setEmailEditorText,
} from '../../email-compose/tests/editor';
import { DraftReplyButton } from '../components/draft-reply-button';
import { EmailThreadStateProvider } from '../context/email-thread-state-context';
import {
  type DraftReplyState,
  type EmailThreadDraftReply,
  EmailThreadViewProvider,
} from '../context/email-thread-view-context';
import { createEmailThreadState } from '../primitives/email-thread-state';
import { createThreadContext, message, thread } from '../tests/fixtures';
import { ThreadReplyInput } from './thread-reply-input';

const composer = vi.hoisted(() => ({
  editor: undefined as LexicalEditor | undefined,
}));
vi.mock('@queries/calendar/invitations', () => ({
  invalidateInvitationScheduling: vi.fn(),
}));
// The composer around a real editor: what a rewrite reads and replaces.
vi.mock('../../email-compose/views/reply-input', () => ({
  ReplyInputView: (props: {
    markdownDomRef?: (element: HTMLDivElement) => void;
    footer?: JSX.Element;
  }) => {
    let root!: HTMLDivElement;
    // As in the composer, the editor mounts once its element is in the page.
    onMount(() => composer.editor?.setRootElement(root));
    return (
      <div>
        <div
          contentEditable
          data-testid="editor"
          ref={(element) => {
            root = element;
            props.markdownDomRef?.(element);
          }}
        />
        <div data-testid="footer">{props.footer}</div>
      </div>
    );
  },
}));

const ASK_CHANGE = 'How should Macro change it?';

function createCapability(
  overrides: Partial<EmailThreadDraftReply> = {}
): EmailThreadDraftReply {
  const [state, setState] = createSignal<DraftReplyState>({ phase: 'closed' });
  return {
    available: () => true,
    writing: () => false,
    offline: () => false,
    saved: () => [],
    state,
    draft: () => setState({ phase: 'editing', instruction: '' }),
    cancel: () => setState({ phase: 'closed' }),
    submit: vi.fn(),
    rewrite: vi.fn(async () => undefined),
    ...overrides,
  };
}

/** The reply box of a thread whose draft carries the Rewrite footer. */
function renderDraft(draftReply: EmailThreadDraftReply) {
  const parent = message('parent');
  const draft = message('draft', {
    is_draft: true,
    replying_to_id: parent.db_id,
  });
  const context = createThreadContext({ thread: () => thread([parent]) });
  return render(() => (
    <EmailThreadViewProvider
      value={{
        thread: context,
        compose: createComposeContext(),
        draftReply,
        rendering: {
          renderDraftOrigin: (_id, { onRewrite }) => (
            <button type="button" onClick={onRewrite}>
              Rewrite
            </button>
          ),
        },
      }}
    >
      <EmailThreadStateProvider value={createEmailThreadState(context)}>
        <ThreadReplyInput replyingTo={() => parent} draft={draft} />
      </EmailThreadStateProvider>
    </EmailThreadViewProvider>
  ));
}

const editorText = () => screen.getByTestId('editor').textContent;
// jsdom has no `inert` attribute; Solid sets the property.
const locked = () =>
  screen.getByTestId('editor').closest<HTMLElement>('.contents')?.inert;

beforeEach(() => {
  composer.editor = createEmailEditor('Hello, the first version.');
});

it('rewrites the open draft in place and locks it until the text is there', async () => {
  const answer = Promise.withResolvers<string | undefined>();
  const rewrite = vi.fn(() => answer.promise);
  renderDraft(createCapability({ rewrite }));
  fireEvent.click(screen.getByText('Rewrite'));
  // The row stands in the footer's place.
  expect(screen.getByTestId('footer').textContent).toBe('');

  const row = screen.getByLabelText(ASK_CHANGE);
  fireEvent.input(row, { target: { value: 'shorter ' } });
  fireEvent.keyDown(row, { key: 'Enter' });
  expect(rewrite).toHaveBeenCalledWith('shorter', 'Hello, the first version.');
  expect(screen.getByRole('status').textContent).toContain('Writing a reply…');
  expect(locked()).toBe(true);

  answer.resolve('Hello,\n\nsecond version.');
  await waitFor(() => expect(editorText()).toBe('Hello,second version.'));
  expect(locked()).toBe(false);
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.getByText('Rewrite')).toBeDefined();
});

it('keeps the instruction and the text when a rewrite fails or no longer fits', async () => {
  const answer = Promise.withResolvers<string | undefined>();
  const rewrite = vi
    .fn<EmailThreadDraftReply['rewrite']>()
    .mockResolvedValueOnce(undefined)
    .mockReturnValueOnce(answer.promise);
  renderDraft(createCapability({ rewrite }));
  fireEvent.click(screen.getByText('Rewrite'));
  const row = screen.getByLabelText(ASK_CHANGE);
  fireEvent.input(row, { target: { value: 'warmer' } });
  fireEvent.keyDown(row, { key: 'Enter' });

  expect((await screen.findByRole('alert')).textContent).toContain(
    'Failed to draft a reply'
  );
  expect(screen.getByLabelText<HTMLTextAreaElement>(ASK_CHANGE).value).toBe(
    'warmer'
  );
  fireEvent.click(screen.getByText('Try again'));
  expect(rewrite).toHaveBeenCalledTimes(2);

  if (composer.editor) setEmailEditorText(composer.editor, 'Edited meanwhile.');
  answer.resolve('Too late.');
  expect(await screen.findByRole('alert')).toBeDefined();
  expect(editorText()).toBe('Edited meanwhile.');
});

it('writes nothing over a composer that has closed', async () => {
  const answer = Promise.withResolvers<string | undefined>();
  const view = renderDraft(
    createCapability({ rewrite: vi.fn(() => answer.promise) })
  );
  fireEvent.click(screen.getByText('Rewrite'));
  fireEvent.keyDown(screen.getByLabelText(ASK_CHANGE), { key: 'Enter' });
  view.unmount();
  answer.resolve('Too late.');
  await answer.promise;
  expect(
    composer.editor?.getEditorState().read(() => $getRoot().getTextContent())
  ).toBe('Hello, the first version.');
});

it('asks for one instruction, sends it on Enter and gives the button focus back', async () => {
  const draftReply = createCapability();
  render(() => <DraftReplyButton draftReply={draftReply} />);
  fireEvent.click(screen.getByRole('button', { name: 'Draft reply' }));

  const row = screen.getByLabelText(
    'Tell Macro what to say, or press Enter to let it decide'
  );
  fireEvent.keyDown(row, { key: 'Enter', shiftKey: true });
  fireEvent.keyDown(row, { key: 'Enter', isComposing: true });
  expect(draftReply.submit).not.toHaveBeenCalled();
  fireEvent.keyDown(row, { key: 'Enter' });
  expect(draftReply.submit).toHaveBeenCalledWith('');

  fireEvent.keyDown(row, { key: 'Escape' });
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Draft reply' })
    )
  );
});

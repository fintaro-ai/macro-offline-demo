/**
 * The public page's route view with its route param, the boot shell and the
 * storage service stood in: the page loads the stored HTML document by the id
 * in the link and shows it alone, and a link that names anything else shows
 * that the page isn't available.
 */

import { cleanup, render, screen, waitFor } from '@solidjs/testing-library';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  documentId: 'page-1' as string | undefined,
  dismissed: 0,
  reads: [] as string[],
  documents: {} as Record<
    string,
    { fileType: string; name: string; text: string } | 'fail'
  >,
}));

vi.mock('@app/components/app/boot-shell', () => ({
  dismissBootShell: () => {
    state.dismissed += 1;
  },
}));
vi.mock('@app/demo/variants/page-language', () => ({
  adoptStoredInterfaceLanguage: () => false,
  followStoredInterfaceLanguage: () => () => undefined,
}));
vi.mock('@app/lib/split-router', () => ({
  useRouteParams: () => ({
    get documentId() {
      return state.documentId;
    },
  }),
}));
vi.mock('@solidjs/meta', () => ({
  Title: (props: { children: string }) => (
    <div data-testid="tab-title">{props.children}</div>
  ),
}));
vi.mock('../route', () => ({ sharedArtifactRoute: {} }));
vi.mock('@service-storage/client', async () => {
  const { err, ok } = await import('neverthrow');
  return {
    storageServiceClient: {
      getTextDocument: async (args: { documentId: string }) => {
        state.reads.push(args.documentId);
        const stored = state.documents[args.documentId];
        if (stored === undefined || stored === 'fail') {
          return err([{ code: 'NOT_FOUND', message: 'gone' }]);
        }
        return ok({
          text: stored.text,
          documentMetadata: {
            documentName: stored.name,
            fileType: stored.fileType,
          },
          userAccessLevel: 'view',
        });
      },
    },
  };
});

import { SharedArtifactRouteView } from './shared-artifact-view';

function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(() => (
    <QueryClientProvider client={client}>
      <SharedArtifactRouteView />
    </QueryClientProvider>
  ));
}

beforeEach(() => {
  state.documentId = 'page-1';
  state.documents = {
    'page-1': {
      fileType: 'html',
      name: 'Support KPIs',
      text: '<h1>KPIs</h1>',
    },
    'notes-1': { fileType: 'md', name: 'Notes', text: '# Notes' },
    'broken-1': 'fail',
  };
});

afterEach(() => {
  cleanup();
  state.dismissed = 0;
  state.reads.length = 0;
});

describe('SharedArtifactRouteView', () => {
  it('shows the stored page of the link in a sandboxed frame', async () => {
    mount();
    const frame = (await screen.findByTitle(
      'Support KPIs'
    )) as HTMLIFrameElement;
    expect(frame.getAttribute('srcdoc')).toBe('<h1>KPIs</h1>');
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts');
    expect(state.reads).toEqual(['page-1']);
    expect(state.dismissed).toBe(1);
    expect(screen.getByText('Made with Macro')).toBeTruthy();
    // The tab is named after the page.
    expect(screen.getByTestId('tab-title').textContent).toBe('Support KPIs');
  });

  it('says it is loading until the document arrives', () => {
    mount();
    expect(screen.getByRole('status').textContent).toBe('Loading page');
  });

  it('shows nothing of a document that is not an HTML page', async () => {
    state.documentId = 'notes-1';
    mount();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByTitle('Notes')).toBeNull();
    expect(screen.queryByText('# Notes')).toBeNull();
  });

  it('says the page is not available when the read fails', async () => {
    state.documentId = 'broken-1';
    mount();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('This page isn’t available');
  });

  it('does not read anything for a link without an id', async () => {
    state.documentId = undefined;
    mount();
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(state.reads).toEqual([]);
  });
});

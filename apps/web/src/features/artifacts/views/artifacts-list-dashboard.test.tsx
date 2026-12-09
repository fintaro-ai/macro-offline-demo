import type { EntityData, WithNotification } from '@entity';
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import type { JSX } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ArtifactListSource } from '../context/artifact-source';
import { ArtifactsListView } from './artifacts-list-view';

// Rows draw the three places a row can hold the dashboard action, as the
// shared row does: hover actions, touch actions and the always-shown marker.
vi.mock('@entity', () => ({
  ListEntity: (props: {
    entity: { name: string };
    onClick?: (event: MouseEvent) => void;
    actions?: JSX.Element;
    touchActions?: JSX.Element;
    leadingAction?: JSX.Element;
  }) => (
    <div>
      <button type="button" onClick={(event) => props.onClick?.(event)}>
        {props.entity.name}
      </button>
      <span data-slot="actions">{props.actions}</span>
      <span data-slot="touch">{props.touchActions}</span>
      <span data-slot="leading">{props.leadingAction}</span>
    </div>
  ),
  ListEntityMetadataQueryProvider: (props: { children: JSX.Element }) =>
    props.children,
  ListLayoutProvider: (props: { children: JSX.Element }) => props.children,
}));
vi.mock('@app/demo/sidebar-tabs/ui/add-to-sidebar', () => ({
  SidebarTabRowButton: () => null,
}));
vi.mock('@app/features/home-widgets/views/add-as-dashboard-button', () => ({
  DashboardRowButton: (props: { documentId: string }) => (
    <button type="button" data-dashboard-button={props.documentId}>
      dashboard
    </button>
  ),
  DashboardRowMarker: (props: { documentId: string }) => (
    <i data-dashboard-marker={props.documentId} />
  ),
}));

afterEach(cleanup);

const page = (id: string, name: string): WithNotification<EntityData> => ({
  type: 'document',
  id,
  name,
  fileType: 'html',
  ownerId: 'owner',
  createdAt: '2026-11-01T10:00:00Z',
  updatedAt: '2026-11-01T10:00:00Z',
});

const source = (): ArtifactListSource => ({
  documents: () => [page('a', 'Pipeline'), page('b', 'Support')],
  loading: () => false,
  failed: () => false,
  hasMore: () => false,
  loadingMore: () => false,
  loadMoreFailed: () => false,
  loadMore: vi.fn(async () => {}),
  retry: vi.fn(async () => {}),
});

describe('Artifacts list: dashboards', () => {
  it('gives every row the action and marker for its own page', () => {
    const { container } = render(() => (
      <ArtifactsListView source={source()} onOpen={vi.fn()} />
    ));
    for (const slot of ['actions', 'touch']) {
      const buttons = [
        ...container.querySelectorAll(
          `[data-slot="${slot}"] [data-dashboard-button]`
        ),
      ].map((button) => button.getAttribute('data-dashboard-button'));
      expect(buttons).toEqual(['a', 'b']);
    }
    const markers = [
      ...container.querySelectorAll(
        '[data-slot="leading"] [data-dashboard-marker]'
      ),
    ].map((marker) => marker.getAttribute('data-dashboard-marker'));
    expect(markers).toEqual(['a', 'b']);
  });

  it('opens a page from its name, not from the dashboard action', () => {
    const open = vi.fn();
    render(() => <ArtifactsListView source={source()} onOpen={open} />);
    fireEvent.click(screen.getByRole('button', { name: 'Support' }));
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'b' }),
      expect.anything()
    );
  });
});

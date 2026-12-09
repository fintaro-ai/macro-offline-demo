import type { EntityData, WithNotification } from '@entity';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@solidjs/testing-library';
import type { JSX } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ArtifactListSource } from '../context/artifact-source';
import { ArtifactsListView } from './artifacts-list-view';

// The shared row needs the app's user and tag contexts; this stand-in keeps its
// open button and the row-end actions the list passes, which is what Share uses.
vi.mock('@entity', () => ({
  ListEntity: (props: {
    entity: { name: string };
    onClick?: (event: MouseEvent) => void;
    leadingAction?: JSX.Element;
    touchActions?: JSX.Element;
  }) => (
    <div>
      <button type="button" onClick={(event) => props.onClick?.(event)}>
        {props.entity.name}
      </button>
      <div data-testid="row-end">{props.leadingAction}</div>
      <div data-testid="touch-end">{props.touchActions}</div>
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
  DashboardRowButton: () => null,
  DashboardRowMarker: () => null,
}));

afterEach(cleanup);

function page(id: string, name: string): WithNotification<EntityData> {
  return {
    type: 'document',
    id,
    name,
    fileType: 'html',
    ownerId: 'owner',
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-11-01T10:00:00Z',
  };
}

function source(documents: WithNotification<EntityData>[]): ArtifactListSource {
  return {
    documents: () => documents,
    loading: () => false,
    failed: () => false,
    hasMore: () => false,
    loadingMore: () => false,
    loadMoreFailed: () => false,
    loadMore: vi.fn(async () => {}),
    retry: vi.fn(async () => {}),
  };
}

describe('Share on the Artifacts list', () => {
  it('gives every row a Share button that names its artifact', async () => {
    render(() => (
      <ArtifactsListView
        source={source([page('a', 'Sales pipeline'), page('b', 'Cash flow')])}
        onOpen={vi.fn()}
        onShare={vi.fn()}
      />
    ));
    const rows = within(
      await screen.findByRole('list', { name: 'Artifacts' })
    ).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(
      within(rows[0]).getAllByRole('button', { name: 'Share Sales pipeline' })
        .length
    ).toBeGreaterThan(0);
    expect(
      within(rows[1]).getAllByRole('button', { name: 'Share Cash flow' }).length
    ).toBeGreaterThan(0);
  });

  it('shares the row it was pressed on and does not open it', async () => {
    const onShare = vi.fn();
    const onOpen = vi.fn();
    render(() => (
      <ArtifactsListView
        source={source([page('a', 'Sales pipeline'), page('b', 'Cash flow')])}
        onOpen={onOpen}
        onShare={onShare}
      />
    ));
    const rows = within(
      await screen.findByRole('list', { name: 'Artifacts' })
    ).getAllByRole('listitem');
    fireEvent.click(
      within(rows[1]).getAllByRole('button', { name: 'Share Cash flow' })[0]
    );
    expect(onShare).toHaveBeenCalledTimes(1);
    expect(onShare).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('can be reached and pressed from the keyboard', async () => {
    const onShare = vi.fn();
    render(() => (
      <ArtifactsListView
        source={source([page('a', 'Sales pipeline')])}
        onOpen={vi.fn()}
        onShare={onShare}
      />
    ));
    await screen.findByRole('list', { name: 'Artifacts' });
    const button = screen.getAllByRole('button', {
      name: 'Share Sales pipeline',
    })[0];
    button.focus();
    expect(document.activeElement).toBe(button);
    expect(button.tabIndex).toBeGreaterThanOrEqual(0);
    // A native button turns Enter and Space into a click.
    fireEvent.keyDown(button, { key: 'Enter' });
    fireEvent.click(button);
    expect(onShare).toHaveBeenCalledTimes(1);
  });

  it('offers no Share button where sharing is not wired', async () => {
    render(() => (
      <ArtifactsListView
        source={source([page('a', 'Sales pipeline')])}
        onOpen={vi.fn()}
      />
    ));
    await screen.findByRole('list', { name: 'Artifacts' });
    expect(screen.queryAllByRole('button', { name: /^Share / })).toHaveLength(
      0
    );
  });
});

import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, expect, it, vi } from 'vitest';
import { DriveRedesignCreateMenu } from './drive-redesign-create-menu';

const flag = vi.hoisted(() => ({ on: false }));

vi.mock('@core/constant/featureFlags', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@core/constant/featureFlags')>()),
  get enableUpstreamPreviewPorts() {
    return { key: 'enable-upstream-preview-ports', override: flag.on };
  },
}));
vi.mock('@app/features/command/Launcher', () => ({
  CREATABLE_BLOCKS: [{ label: 'Document', blockName: 'md', icon: () => null }],
  useCreatableEnabled: () => () => true,
}));
vi.mock('./context/drive-context', () => ({
  useDriveView: () => ({
    state: { projectId: () => undefined },
    sidebar: { folders: () => [] },
    actions: { uploadFiles: vi.fn(), uploadFolder: vi.fn() },
  }),
}));
vi.mock('./context/drive-redesign-context', () => ({
  useDriveRedesign: () => ({
    host: { openCreateFolderWithFiles: vi.fn(), createNewItem: vi.fn() },
  }),
}));

afterEach(() => {
  cleanup();
  flag.on = false;
});

async function openMenu() {
  render(() => <DriveRedesignCreateMenu onStartInlineFolder={vi.fn()} />);
  fireEvent.keyDown(
    screen.getByRole('button', { name: 'New file or folder in Drive' }),
    { key: 'Enter' }
  );
  return screen.findByRole('menu');
}

it('keeps the narrow menu with wrapping descriptions without the flag', async () => {
  const menu = await openMenu();

  expect(menu.className).toContain('w-80');
  expect(menu.className).not.toContain('w-[32rem]');
  for (const item of screen.getAllByRole('menuitem')) {
    expect(item.className).toContain('py-3');
  }
  // Each choice's body keeps main's markup, class strings included.
  const item = screen.getByRole('menuitem', { name: 'New folder' });
  const description = document.getElementById(
    item.getAttribute('aria-describedby') ?? ''
  );
  const body = description?.parentElement;
  expect(description?.getAttribute('class')).toBe(
    'whitespace-normal font-[family-name:Inter_Variable,sans-serif] text-xs font-normal text-ink-extra-muted'
  );
  expect(description?.previousElementSibling?.hasAttribute('class')).toBe(
    false
  );
  expect(body?.getAttribute('class')).toBe(
    'flex min-w-0 flex-1 flex-col gap-1'
  );
  expect(body?.previousElementSibling?.getAttribute('class')).toBe(
    'mt-0.5 size-5 shrink-0'
  );
});

it('shows the wide single-line menu with the flag', async () => {
  flag.on = true;
  const menu = await openMenu();

  expect(menu.className).toContain('w-[32rem]');
  expect(menu.className).not.toContain('w-80');
  for (const item of screen.getAllByRole('menuitem')) {
    expect(item.className).not.toContain('py-3');
  }
});

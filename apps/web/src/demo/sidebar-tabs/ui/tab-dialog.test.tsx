import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ICON_GRID_COLUMNS, SidebarTabDialog } from './tab-dialog';

// The grid draws lazily loaded icons; a loaded machine needs the time.
vi.setConfig({ testTimeout: 30_000 });

vi.mock('@core/mobile/isMobile', () => ({ isMobile: () => false }));
vi.mock('@core/mobile/isTouchDevice', () => ({ isTouchDevice: () => false }));

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(props: Partial<Parameters<typeof SidebarTabDialog>[0]> = {}) {
  const onSubmit = vi.fn();
  const onRemove = vi.fn();
  const closed = vi.fn();
  function Host() {
    const [open, setOpen] = createSignal(true);
    return (
      <SidebarTabDialog
        open={open()}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) closed();
        }}
        documentId="doc-1"
        documentName="Sales pipeline"
        onSubmit={onSubmit}
        {...props}
      />
    );
  }
  render(() => <Host />);
  return { onSubmit, onRemove, closed };
}

const option = (name: string) =>
  screen.findByRole('radio', { name: `Icon ${name}` });

describe('adding an artifact to the sidebar', () => {
  it('opens with the artifact name in the name field and the preview', async () => {
    setup();
    expect(await screen.findByText('Add to sidebar')).toBeTruthy();
    const name = screen.getByTestId<HTMLInputElement>('sidebar-tab-name');
    expect(name.value).toBe('Sales pipeline');
    expect(screen.getByTestId('sidebar-tab-preview-name').textContent).toBe(
      'Sales pipeline'
    );
  });

  it('shows the typed name in the preview at once', async () => {
    setup();
    const name = await screen.findByTestId('sidebar-tab-name');
    fireEvent.input(name, { target: { value: '  Pipeline   Q3 ' } });
    expect(screen.getByTestId('sidebar-tab-preview-name').textContent).toBe(
      'Pipeline Q3'
    );
  });

  it('starts on the default icon and hands the picked icon and name over on Add', async () => {
    const { onSubmit, closed } = setup();
    expect((await option('chart bar')).getAttribute('aria-checked')).toBe(
      'true'
    );
    fireEvent.click(await option('acorn'));
    expect((await option('acorn')).getAttribute('aria-checked')).toBe('true');
    expect((await option('chart bar')).getAttribute('aria-checked')).toBe(
      'false'
    );
    fireEvent.input(screen.getByTestId('sidebar-tab-name'), {
      target: { value: 'Pipeline' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onSubmit).toHaveBeenCalledWith({
      documentId: 'doc-1',
      name: 'Pipeline',
      icon: 'acorn',
    });
    expect(closed).toHaveBeenCalled();
  });

  it('falls back to the artifact name when the field is emptied', async () => {
    const { onSubmit } = setup();
    fireEvent.input(await screen.findByTestId('sidebar-tab-name'), {
      target: { value: '   ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onSubmit.mock.calls[0]?.[0].name).toBe('Sales pipeline');
  });

  it('cannot add without any name', async () => {
    const { onSubmit } = setup({ documentName: '' });
    fireEvent.input(await screen.findByTestId('sidebar-tab-name'), {
      target: { value: '' },
    });
    const add = screen.getByRole<HTMLButtonElement>('button', { name: 'Add' });
    expect(add.disabled).toBe(true);
    fireEvent.click(add);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('Cancel closes without adding', async () => {
    const { onSubmit, closed } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(closed).toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('the icon search', () => {
  it('narrows the grid to matching icons and says when nothing matches', async () => {
    setup();
    const search = await screen.findByTestId('sidebar-tab-search');
    fireEvent.input(search, { target: { value: 'rocket' } });
    expect(await option('rocket')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Icon house' })).toBeNull();
    fireEvent.input(search, { target: { value: 'zzzz' } });
    expect(await screen.findByText('No icon matches “zzzz”')).toBeTruthy();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('shows a page of icons and more on request', async () => {
    setup();
    await option('chart bar');
    const first = screen.getAllByRole('radio').length;
    expect(first).toBe(ICON_GRID_COLUMNS * 12);
    fireEvent.click(screen.getByRole('button', { name: 'Show more icons' }));
    expect(screen.getAllByRole('radio').length).toBeGreaterThan(first);
  });

  it('does not submit the form when Enter is pressed while searching', async () => {
    const { onSubmit } = setup();
    const search = await screen.findByTestId('sidebar-tab-search');
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('keyboard navigation of the grid', () => {
  it('moves focus with the arrow keys and picks with Space or Enter', async () => {
    setup();
    await option('chart bar');
    const cells = screen.getAllByRole('radio');
    cells[0]?.focus();
    fireEvent.keyDown(cells[0] as HTMLElement, { key: 'ArrowRight' });
    await Promise.resolve();
    expect(document.activeElement).toBe(cells[1]);
    fireEvent.keyDown(cells[1] as HTMLElement, { key: 'ArrowDown' });
    await Promise.resolve();
    expect(document.activeElement).toBe(cells[1 + ICON_GRID_COLUMNS]);
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'End' });
    await Promise.resolve();
    expect(document.activeElement).toBe(cells.at(-1));
  });

  it('keeps one tab stop in the grid', async () => {
    setup();
    await option('chart bar');
    const stops = screen
      .getAllByRole('radio')
      .filter((cell) => cell.tabIndex === 0);
    expect(stops).toHaveLength(1);
    expect(stops[0]?.getAttribute('aria-checked')).toBe('true');
  });

  it('moves from the search field into the grid with the Down arrow', async () => {
    setup();
    const search = await screen.findByTestId('sidebar-tab-search');
    await option('chart bar');
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    await Promise.resolve();
    expect(document.activeElement?.getAttribute('role')).toBe('radio');
  });
});

describe('editing a tab', () => {
  it('shows the tab as it is and saves a new icon and name', async () => {
    const { onSubmit } = setup({
      existing: { name: 'Pipeline', icon: 'acorn' },
    });
    expect(await screen.findByText('Edit sidebar tab')).toBeTruthy();
    expect(screen.getByTestId<HTMLInputElement>('sidebar-tab-name').value).toBe(
      'Pipeline'
    );
    expect((await option('acorn')).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(await option('address book'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith({
      documentId: 'doc-1',
      name: 'Pipeline',
      icon: 'address-book',
    });
  });

  it('offers Remove only while editing', async () => {
    const onRemove = vi.fn();
    setup({ existing: { name: 'Pipeline', icon: 'rocket' }, onRemove });
    fireEvent.click(
      await screen.findByRole('button', { name: 'Remove from sidebar' })
    );
    expect(onRemove).toHaveBeenCalled();
    cleanup();
    setup({ onRemove });
    await screen.findByText('Add to sidebar');
    expect(
      screen.queryByRole('button', { name: 'Remove from sidebar' })
    ).toBeNull();
  });

  it('treats an unknown saved icon as the default', async () => {
    setup({ existing: { name: 'Pipeline', icon: 'gone' } });
    expect((await option('chart bar')).getAttribute('aria-checked')).toBe(
      'true'
    );
  });
});

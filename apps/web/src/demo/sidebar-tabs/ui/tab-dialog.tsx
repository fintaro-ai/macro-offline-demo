/**
 * The icon selector of a sidebar tab: a name field prefilled with the
 * artifact's name, a searchable grid of Macro's interface icons (arrow keys
 * move through it), a live preview of the tab as the rail and the sidebar
 * draw it, and Add / Cancel. The same dialog edits a tab that exists.
 */
import { t } from '@app/lib/i18n';
import { NavGlyph } from '@components/app/sidebar-next/nav-glyph';
import { isMobile } from '@core/mobile/isMobile';
import { Button, cn, Dialog, Input, Panel } from '@ui';
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  on,
  Show,
  untrack,
} from 'solid-js';
import { filterIconNames, gridMove, iconDisplayName } from '../icon-search';
import { ICON_NAMES, resolveIconName, tabIcon } from '../icons';
import {
  cleanTabName,
  DEFAULT_TAB_ICON,
  MAX_TAB_NAME_LENGTH,
  type SidebarTab,
} from '../tabs';

/** Icons per row of the grid, and so the step of the Up and Down keys. */
export const ICON_GRID_COLUMNS = 7;
/** How many icons show before Show more; a multiple of the columns. */
export const ICON_PAGE_SIZE = ICON_GRID_COLUMNS * 12;

const FORM_ID = 'sidebar-tab-form';

/** The tab as the rail (a button) and the sidebar (a row) will draw it. */
export function TabPreview(props: { icon: string; name: string }) {
  const glyph = () => tabIcon(props.icon);
  return (
    <div
      data-testid="sidebar-tab-preview"
      aria-label={t('sidebarTabs.previewLabel')}
      role="group"
      class="flex items-center gap-4 rounded-xl bg-surface-0 p-3"
    >
      <div class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-hover text-ink">
        <NavGlyph
          icon={glyph().icon}
          iconActive={glyph().iconActive}
          filled
          class="size-5"
        />
      </div>
      <div class="flex min-w-0 flex-1 items-center gap-2 rounded-lg bg-hover px-2 py-1.5 text-sm text-ink">
        <NavGlyph
          icon={glyph().icon}
          iconActive={glyph().iconActive}
          filled
          class="size-4"
        />
        <span class="min-w-0 truncate" data-testid="sidebar-tab-preview-name">
          {props.name}
        </span>
      </div>
    </div>
  );
}

function IconGrid(props: {
  names: readonly string[];
  selected: string;
  onSelect: (name: string) => void;
  /** Hands focus to the grid's current cell, set by the grid. */
  focusRef: (focus: () => void) => void;
}) {
  let grid: HTMLDivElement | undefined;
  const [focused, setFocused] = createSignal(0);
  // The cell that takes Tab: the selected icon while it shows, else the first.
  const tabStop = () => {
    const index = focused();
    if (index > 0 && index < props.names.length) return index;
    const selected = props.names.indexOf(props.selected);
    return selected >= 0 ? selected : 0;
  };
  const focusCell = (index: number) => {
    setFocused(index);
    queueMicrotask(() =>
      grid?.querySelector<HTMLElement>(`[data-icon-index="${index}"]`)?.focus()
    );
  };
  props.focusRef(() => focusCell(tabStop()));
  // A new result list starts at its first icon.
  createEffect(
    on(
      () => props.names,
      () => setFocused(0)
    )
  );

  return (
    <div
      ref={grid}
      role="radiogroup"
      aria-label={t('sidebarTabs.iconsLabel')}
      class="grid gap-1"
      style={{
        'grid-template-columns': `repeat(${ICON_GRID_COLUMNS}, minmax(0, 1fr))`,
      }}
      onKeyDown={(event) => {
        const target = (event.target as HTMLElement).closest<HTMLElement>(
          '[data-icon-index]'
        );
        if (!target) return;
        const next = gridMove(
          event.key,
          Number(target.dataset.iconIndex),
          props.names.length,
          ICON_GRID_COLUMNS
        );
        if (next === undefined) return;
        event.preventDefault();
        focusCell(next);
      }}
    >
      <For each={props.names}>
        {(name, index) => {
          const Icon = tabIcon(name).icon;
          const selected = () => props.selected === name;
          return (
            <button
              type="button"
              role="radio"
              aria-checked={selected()}
              aria-label={t('sidebarTabs.iconOption', {
                name: iconDisplayName(name),
              })}
              title={iconDisplayName(name)}
              tabIndex={index() === tabStop() ? 0 : -1}
              data-icon-index={index()}
              data-icon-name={name}
              class={cn(
                'flex aspect-square min-h-9 cursor-default items-center justify-center rounded-lg text-ink-muted outline-none hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-accent',
                selected() && 'bg-accent/15 text-accent-ink ring-1 ring-accent'
              )}
              onClick={() => props.onSelect(name)}
              onFocus={() => setFocused(index())}
            >
              <Icon aria-hidden="true" class="size-5" />
            </button>
          );
        }}
      </For>
    </div>
  );
}

export type SidebarTabDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: string;
  /** The artifact's own name, the name field's start and its fallback. */
  documentName: string;
  /** The tab being edited; absent when the artifact is added. */
  existing?: Pick<SidebarTab, 'name' | 'icon'>;
  onSubmit: (tab: SidebarTab) => void;
  /** Takes the tab off the sidebar; offered only while editing. */
  onRemove?: () => void;
};

/** The dialog's body, mounted while it is open so each open starts fresh. */
function SidebarTabDialogBody(props: SidebarTabDialogProps) {
  const initial = untrack(() => ({
    name: props.existing?.name ?? props.documentName,
    icon: resolveIconName(props.existing?.icon ?? DEFAULT_TAB_ICON),
  }));
  const [name, setName] = createSignal(initial.name);
  const [icon, setIcon] = createSignal(initial.icon);
  const [query, setQuery] = createSignal('');
  const [limit, setLimit] = createSignal(ICON_PAGE_SIZE);
  let focusGrid: () => void = () => {};

  const matches = createMemo(() => filterIconNames(ICON_NAMES, query()));
  const shown = createMemo(() => matches().slice(0, limit()));
  const finalName = () => cleanTabName(name(), props.documentName);
  const editing = () => props.existing !== undefined;

  const submit = (event?: Event) => {
    event?.preventDefault();
    const clean = finalName();
    if (!clean) return;
    props.onSubmit({
      documentId: props.documentId,
      name: clean,
      icon: icon(),
    });
    props.onOpenChange(false);
  };

  return (
    <Panel
      depth={2}
      class={isMobile() ? undefined : 'max-h-[85dvh] rounded-xl text-ink'}
    >
      <Panel.Header class="px-5">
        <Dialog.Title class="font-semibold">
          {editing()
            ? t('sidebarTabs.dialogTitleEdit')
            : t('sidebarTabs.dialogTitleAdd')}
        </Dialog.Title>
      </Panel.Header>
      <Panel.Body scroll={!isMobile()} class="flex flex-col gap-3 p-5">
        <Dialog.Description class="text-sm text-ink-muted">
          {t('sidebarTabs.dialogDescription')}
        </Dialog.Description>
        <form id={FORM_ID} class="flex flex-col gap-3" onSubmit={submit}>
          <label class="flex flex-col gap-1 text-xs font-medium text-ink-muted">
            {t('sidebarTabs.nameLabel')}
            <Input
              value={name()}
              maxLength={MAX_TAB_NAME_LENGTH * 2}
              placeholder={t('sidebarTabs.namePlaceholder')}
              data-testid="sidebar-tab-name"
              onInput={(event) => setName(event.currentTarget.value)}
            />
          </label>
          <TabPreview icon={icon()} name={finalName()} />
          <Input
            type="search"
            value={query()}
            aria-label={t('sidebarTabs.searchLabel')}
            placeholder={t('sidebarTabs.searchPlaceholder')}
            autocomplete="off"
            data-testid="sidebar-tab-search"
            onInput={(event) => {
              setQuery(event.currentTarget.value);
              setLimit(ICON_PAGE_SIZE);
            }}
            onKeyDown={(event) => {
              // Enter must not submit the form while someone is searching.
              if (event.key === 'Enter' || event.key === 'ArrowDown') {
                event.preventDefault();
                focusGrid();
              }
            }}
          />
          <Show
            when={shown().length > 0}
            fallback={
              <p class="py-6 text-center text-sm text-ink-muted">
                {t('sidebarTabs.noIcons', { query: query().trim() })}
              </p>
            }
          >
            <IconGrid
              names={shown()}
              selected={icon()}
              onSelect={setIcon}
              focusRef={(focus) => {
                focusGrid = focus;
              }}
            />
            <Show when={matches().length > shown().length}>
              <Button
                variant="ghost"
                size="sm"
                class="self-center"
                onClick={() => setLimit((current) => current + ICON_PAGE_SIZE)}
              >
                {t('sidebarTabs.showMore')}
              </Button>
            </Show>
          </Show>
        </form>
      </Panel.Body>
      <Dialog.Footer class="justify-end gap-2 px-5">
        <Show when={editing() && props.onRemove}>
          {(remove) => (
            <Button
              variant="ghost"
              class="mr-auto"
              onClick={() => {
                remove()();
                props.onOpenChange(false);
              }}
            >
              {t('sidebarTabs.remove')}
            </Button>
          )}
        </Show>
        <Button variant="ghost" onClick={() => props.onOpenChange(false)}>
          {t('sidebarTabs.cancel')}
        </Button>
        <Button
          variant="primary"
          type="submit"
          form={FORM_ID}
          disabled={!finalName()}
        >
          {editing()
            ? t('sidebarTabs.confirmSave')
            : t('sidebarTabs.confirmAdd')}
        </Button>
      </Dialog.Footer>
    </Panel>
  );
}

export function SidebarTabDialog(props: SidebarTabDialogProps) {
  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      position="center"
      class={isMobile() ? undefined : 'w-[26rem] max-w-[calc(100vw-16px)]'}
    >
      <Show when={props.open}>
        <SidebarTabDialogBody {...props} />
      </Show>
    </Dialog>
  );
}

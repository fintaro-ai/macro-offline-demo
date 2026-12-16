/**
 * UIX's launcher: one plain bar along the top, every entry one of Macro's
 * own basic buttons (`buttonClasses` from the design system), so the kit
 * reads as Macro's button set laid out as navigation. Macro's modules come
 * from the live frame's report, grouped as the demo groups them, then the
 * kit's own views; a phone gets the same buttons as a bottom bar. Every
 * entry carries `data-kit-launch` (and `data-kind`) for `kit-check.ts`.
 *
 * On a desktop only the entry in front shows its label; the others are
 * icon buttons, named and titled by their label.
 *
 * Gestures: a click opens the module; a click on the one in front takes it
 * home; Shift-click or a middle click opens it too (a pane has no second
 * window); resting the pointer for `PRELOAD_REST_MS` loads the module's
 * code; Alt+1…9 open the entries by number (the shell's keys).
 */
import { t } from '@app/lib/i18n';
import CheckIcon from '@icon/system/regular/check.svg';
import {
  type ButtonSize,
  type ButtonVariant,
  buttonClasses,
} from '@ui/components/Button';
import { Dropdown } from '@ui/components/Dropdown';
import { createSignal, For, onCleanup, Show } from 'solid-js';
import type { VariantNavMessage } from '../frame-messages';
import {
  groupLabel,
  type KitModuleGroup,
  moduleMeta,
  numberOf,
  type WindowMark,
} from '../kit/launcher';
import { MacroIcon } from '../kit/macro-icon';
import { isLive, nativeView } from './catalog';
import { Glyph } from './icons';

/** How long a pointer rests on an entry before its module's code loads. */
export const PRELOAD_REST_MS = 120;

/**
 * The basic button each entry wears: the entry in front is Macro's
 * secondary button, the others its ghost button.
 */
export function entryVariant(active: boolean): ButtonVariant {
  return active ? 'secondary' : 'ghost';
}

/**
 * The button's size: on a desktop only the entry in front carries its
 * label, so every module fits on one bar; the others are icon buttons named
 * by their label. A phone's bar is icon-only at 44 px.
 */
export function entrySize(active: boolean, phone: boolean): ButtonSize {
  if (phone) return 'icon-md';
  return active ? 'sm' : 'icon-sm';
}

/** A Branding Studio kit the colour menu offers. */
export type BrandChoice = { id: string; name: string };

export type LauncherProps = {
  groups: KitModuleGroup[];
  /** The entry in front: the module shown or the kit view open. */
  active: string | undefined;
  nav: VariantNavMessage | undefined;
  /** Each module's windows on a window desktop (unused in a pane). */
  marks: Record<string, WindowMark>;
  phone: boolean;
  /** The applied brand's name, else the kit's. */
  brandName: string;
  onOpen: (id: string, newWindow: boolean) => void;
  onPreload: (id: string) => void;
  onSearch: () => void;
  onCreate: () => void;
  onExit: () => void;
  /** The Branding Studio's kits, for the colour menu (desktop only). */
  brands: readonly BrandChoice[];
  /** The applied kit's id. */
  brandId: string;
  onBrand: (id: string) => void;
};

/**
 * The colour menu: Macro's own `Dropdown`, its trigger a ghost Macro button.
 * Picking a kit applies it through the Branding Studio, which recolours the
 * page and, through storage, Macro in the frame.
 */
function BrandMenu(props: {
  brands: readonly BrandChoice[];
  brandId: string;
  onBrand: (id: string) => void;
}) {
  const [open, setOpen] = createSignal(false);
  const current = () =>
    props.brands.find((brand) => brand.id === props.brandId)?.name ?? '';
  // Applying a kit rebuilds the list, so the menu closes before it applies.
  const pick = (id: string) => {
    setOpen(false);
    if (id !== props.brandId) props.onBrand(id);
  };
  return (
    <Dropdown placement="bottom-end" open={open()} onOpenChange={setOpen}>
      <Dropdown.Trigger
        variant="ghost"
        size="sm"
        class="ux-command ux-brand-menu"
        aria-label={t('demoVariants.uixColours', { name: current() })}
      >
        <Glyph name="palette" />
        <span class="ux-entry-label">{current()}</span>
      </Dropdown.Trigger>
      <Dropdown.Content class="min-w-56 max-w-80 max-h-[70vh] overflow-y-auto">
        <Dropdown.Group>
          <Dropdown.GroupLabel>
            {t('demoVariants.uixColoursTitle')}
          </Dropdown.GroupLabel>
          <Dropdown.RadioGroup value={props.brandId}>
            <For each={props.brands}>
              {(brand) => (
                <Dropdown.RadioItem
                  value={brand.id}
                  data-brand={brand.id}
                  onSelect={() => pick(brand.id)}
                >
                  <span class="flex-1">{brand.name}</span>
                  <Dropdown.ItemIndicator>
                    <CheckIcon class="size-3.5 text-ink" />
                  </Dropdown.ItemIndicator>
                </Dropdown.RadioItem>
              )}
            </For>
          </Dropdown.RadioGroup>
        </Dropdown.Group>
      </Dropdown.Content>
    </Dropdown>
  );
}

type EntryProps = {
  id: string;
  number: number;
  active: boolean;
  phone: boolean;
  count?: number;
  mark?: WindowMark;
  onOpen: (id: string, newWindow: boolean) => void;
  onPreload: (id: string) => void;
};

function entryLabel(id: string): string {
  const view = nativeView(id);
  return view ? t(view.nameKey) : moduleMeta(id).label();
}

function Entry(props: EntryProps) {
  const iconOnly = () => props.phone || !props.active;
  let rest: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(rest));
  return (
    <button
      type="button"
      class={buttonClasses({
        variant: entryVariant(props.active),
        size: entrySize(props.active, props.phone),
        class: 'ux-entry',
      })}
      data-kit-launch={props.id}
      data-kind={isLive(props.id) ? 'macro' : 'native'}
      data-mark={props.mark?.state}
      data-icon-only={iconOnly() ? '' : undefined}
      aria-current={props.active ? 'page' : undefined}
      aria-label={iconOnly() ? entryLabel(props.id) : undefined}
      aria-keyshortcuts={props.number > 0 ? `Alt+${props.number}` : undefined}
      title={
        props.number > 0
          ? `${entryLabel(props.id)} · Alt+${props.number}`
          : entryLabel(props.id)
      }
      onClick={(event) => props.onOpen(props.id, event.shiftKey)}
      onAuxClick={(event) => {
        if (event.button !== 1) return;
        event.preventDefault();
        props.onOpen(props.id, true);
      }}
      onPointerEnter={() => {
        clearTimeout(rest);
        rest = setTimeout(() => props.onPreload(props.id), PRELOAD_REST_MS);
      }}
      onPointerLeave={() => clearTimeout(rest)}
    >
      <Show
        when={nativeView(props.id)}
        fallback={<MacroIcon id={props.id} class="ux-glyph" />}
      >
        {(view) => <Glyph name={view().icon} />}
      </Show>
      <Show when={!iconOnly()}>
        <span class="ux-entry-label">{entryLabel(props.id)}</span>
      </Show>
      <Show when={props.count}>
        {(count) => <span class="ux-count">{count()}</span>}
      </Show>
    </button>
  );
}

export function Launcher(props: LauncherProps) {
  return (
    <nav
      class="ux-launcher"
      data-phone={props.phone ? '' : undefined}
      aria-label={t('demoVariants.uixLauncher')}
    >
      <Show when={!props.phone}>
        <div class="ux-brand">{props.brandName}</div>
      </Show>
      <div class="ux-groups">
        <For each={props.groups}>
          {(group) => (
            <section
              class="ux-group"
              aria-label={
                groupLabel(group.id, () => t('demoVariants.uixViews')) ||
                undefined
              }
            >
              <For each={group.ids}>
                {(id) => (
                  <Entry
                    id={id}
                    number={numberOf(id, props.groups)}
                    active={props.active === id}
                    phone={props.phone}
                    count={props.nav?.unread[id]?.count}
                    mark={props.marks[id]}
                    onOpen={props.onOpen}
                    onPreload={props.onPreload}
                  />
                )}
              </For>
            </section>
          )}
        </For>
      </div>
      <div class="ux-commands">
        <Show when={!props.phone && props.brands.length > 1}>
          <BrandMenu
            brands={props.brands}
            brandId={props.brandId}
            onBrand={props.onBrand}
          />
        </Show>
        <button
          type="button"
          class={buttonClasses({
            variant: 'secondary',
            size: props.phone ? 'icon-md' : 'sm',
            class: 'ux-command',
          })}
          aria-label={props.phone ? t('demoVariants.uixSearch') : undefined}
          onClick={() => props.onSearch()}
        >
          <Glyph name="search" />
          <Show when={!props.phone}>
            <span>{t('demoVariants.uixSearch')}</span>
          </Show>
        </button>
        <Show when={!props.phone}>
          <button
            type="button"
            class={buttonClasses({
              variant: 'primary',
              size: 'sm',
              class: 'ux-command',
            })}
            onClick={() => props.onCreate()}
          >
            <Glyph name="plus" />
            <span>{t('demoVariants.uixNew')}</span>
          </button>
        </Show>
        <button
          type="button"
          class={buttonClasses({
            variant: 'outline',
            size: props.phone ? 'icon-md' : 'sm',
            class: 'ux-command ux-exit',
          })}
          aria-label={t('demoVariants.uixExit')}
          onClick={() => props.onExit()}
        >
          <Glyph name="exit" />
          <Show when={!props.phone}>
            <span>{t('demoVariants.uixExit')}</span>
          </Show>
        </button>
      </div>
    </nav>
  );
}

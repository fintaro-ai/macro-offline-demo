/**
 * Werkbank's launcher: Macro's modules as the live frame reports them,
 * grouped as the demo groups them and drawn as the icons of a floating dock;
 * on a phone, a bottom bar of four modules, Search and the exit.
 *
 * The dock: modules (those that do not fit wait in a tray), a running dot
 * under every module with a window, a divider, the windows put away (each
 * one's tile, which a window flies into and out of) and the stack that shows
 * every window at once. The pointer magnifies the icons near it by scaling
 * them (`transform` only, mouse only, not under reduced motion).
 */
import { t } from '@app/lib/i18n';
import { createMemo, For, Show } from 'solid-js';
import type { VariantNavMessage, VariantWindowInfo } from '../frame-messages';
import { DemoEntry } from '../kit/demo-entry';
import {
  type KitModuleGroup,
  numberOf,
  type WindowMark,
} from '../kit/launcher';
import { DOCK_TOUCH_SIZE, dockLayout, dockScales, dockSplit } from './dock';
import { PutAwayTile, StackButton, TrayButton } from './dock-parts';
import { Entry } from './entry';
import { Glyph } from './icons';
import type { Popup } from './topline';

export type LauncherProps = {
  groups: KitModuleGroup[];
  /** The entry in front: the module shown or the kit view open. */
  active: string | undefined;
  nav: VariantNavMessage | undefined;
  /** Each module's windows on a window desktop. */
  marks: Record<string, WindowMark>;
  phone: boolean;
  width: number;
  /** The windows put away, in the order they were. */
  away: VariantWindowInfo[];
  windowCount: number;
  overview: boolean;
  popup: Popup | undefined;
  onPopup: (popup: Popup | undefined) => void;
  onOpen: (id: string, newWindow: boolean) => void;
  onPreload: (id: string) => void;
  onRestore: (win: VariantWindowInfo, from: HTMLElement) => void;
  onOverview: () => void;
  onSearch: () => void;
  onCreate: () => void;
  onExit: () => void;
};

function reducedMotion(): boolean {
  return (
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function coarsePointer(): boolean {
  return (
    typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  );
}

/** Sets each slot's scale for a pointer at `pointerX`; none resets them. */
function magnify(dock: HTMLElement, pointerX: number | undefined) {
  const slots = [...dock.querySelectorAll<HTMLElement>('[data-wb-slot]')];
  const centers = slots.map((slot) => {
    const box = slot.getBoundingClientRect();
    return box.left + box.width / 2;
  });
  const scales = dockScales(centers, pointerX);
  slots.forEach((slot, index) => {
    slot.style.setProperty('--wb-scale', String(scales[index] ?? 1));
  });
}

function Dock(props: LauncherProps) {
  const ids = createMemo(() => props.groups.flatMap((group) => group.ids));
  const layout = createMemo(() =>
    dockLayout(
      props.width,
      ids().length,
      props.away.length,
      coarsePointer() ? DOCK_TOUCH_SIZE : undefined
    )
  );
  const split = createMemo(() => dockSplit(ids(), layout().capacity));
  let frame: number | undefined;
  const onMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || reducedMotion()) return;
    const dock = event.currentTarget as HTMLElement;
    const x = event.clientX;
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = undefined;
      magnify(dock, x);
    });
  };
  const onLeave = (event: PointerEvent) => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    magnify(event.currentTarget as HTMLElement, undefined);
  };
  const entry = (id: string, shape: 'dock' | 'row') => (
    <Entry
      id={id}
      number={numberOf(id, props.groups)}
      shape={shape}
      active={props.active === id}
      count={props.nav?.unread[id]?.count}
      mark={props.marks[id]}
      onOpen={props.onOpen}
      onPreload={props.onPreload}
    />
  );
  return (
    <div class="wb-dock-row">
      <nav
        class="wb-dock"
        aria-label={t('demoVariants.werkbankLauncher')}
        style={{ '--wb-size': `${layout().size}px` }}
        onPointerMove={onMove}
        onPointerLeave={onLeave}
      >
        <For each={split().shown}>{(id) => entry(id, 'dock')}</For>
        <Show when={split().more.length > 0}>
          <TrayButton
            open={props.popup?.kind === 'tray'}
            onPress={() =>
              props.onPopup(
                props.popup?.kind === 'tray' ? undefined : { kind: 'tray' }
              )
            }
          />
        </Show>
        <span class="wb-divider" role="separator" aria-orientation="vertical" />
        <div
          class="wb-away-zone"
          role="group"
          aria-label={t('demoVariants.werkbankDockPut')}
        >
          <For each={props.away}>
            {(win) => <PutAwayTile win={win} onRestore={props.onRestore} />}
          </For>
        </div>
        <StackButton
          count={props.windowCount}
          on={props.overview}
          onPress={props.onOverview}
        />
      </nav>
      <Show when={props.popup?.kind === 'tray'}>
        <div class="wb-popup wb-tray" role="group">
          <For each={split().more}>{(id) => entry(id, 'row')}</For>
        </div>
      </Show>
    </div>
  );
}

function PhoneBar(props: LauncherProps) {
  return (
    <nav class="wb-phonebar" aria-label={t('demoVariants.werkbankPhoneBar')}>
      <For each={props.groups.flatMap((group) => group.ids)}>
        {(id) => (
          <Entry
            id={id}
            number={numberOf(id, props.groups)}
            shape="phone"
            active={props.active === id}
            count={props.nav?.unread[id]?.count}
            mark={props.marks[id]}
            onOpen={props.onOpen}
            onPreload={props.onPreload}
          />
        )}
      </For>
      <button
        type="button"
        class="wb-command"
        aria-label={t('demoVariants.werkbankSearch')}
        onClick={() => props.onSearch()}
      >
        <Glyph name="search" />
      </button>
      <DemoEntry compact class="wb-command wb-demo" />
      <button
        type="button"
        class="wb-command"
        aria-label={t('demoVariants.werkbankNew')}
        onClick={() => props.onCreate()}
      >
        <Glyph name="plus" />
      </button>
      <button
        type="button"
        class="wb-command wb-exit"
        aria-label={t('demoVariants.werkbankExit')}
        onClick={() => props.onExit()}
      >
        <Glyph name="exit" />
      </button>
    </nav>
  );
}

export function Launcher(props: LauncherProps) {
  return (
    <Show when={props.phone} fallback={<Dock {...props} />}>
      <PhoneBar {...props} />
    </Show>
  );
}

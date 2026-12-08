/**
 * A Macro module's own icon (`SIDEBAR_NEXT_NAV_ITEMS`), for any kit's
 * launcher, tab bar or window badge. Draws nothing for an id Macro does not
 * know (a kit's own view), so the kit draws its own glyph there.
 */
import { Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { navItemOf } from './launcher';

export function MacroIcon(props: { id: string; class?: string }) {
  return (
    <Show when={navItemOf(props.id)?.icon}>
      {(icon) => (
        <Dynamic component={icon()} class={props.class} aria-hidden="true" />
      )}
    </Show>
  );
}

/** Whether Macro has an icon for module `id`. */
export function hasMacroIcon(id: string): boolean {
  return navItemOf(id)?.icon !== undefined;
}

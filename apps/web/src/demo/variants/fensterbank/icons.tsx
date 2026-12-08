/**
 * Fensterbank's glyphs: inline SVG drawn for this kit, in `currentColor` on a
 * 24 px grid. Add glyphs here; never copy another product's icons. Macro's
 * modules keep Macro's own icons (`MacroIcon`).
 */
import { Match, Switch } from 'solid-js';

export type GlyphName =
  | 'start'
  | 'search'
  | 'plus'
  | 'exit'
  | 'minimize'
  | 'maximize'
  | 'restore'
  | 'close'
  | 'bell'
  | 'sliders'
  | 'sun'
  | 'moon'
  | 'system'
  | 'windows'
  | 'pin'
  | 'check'
  | 'globe'
  | 'chevron-up';

export function Glyph(props: { name: GlyphName }) {
  return (
    <svg
      class="fb-glyph"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <Switch>
        {/* A window with a sill under it: the kit's own mark. */}
        <Match when={props.name === 'start'}>
          <path d="M7 4h10a1 1 0 0 1 1 1v10H6V5a1 1 0 0 1 1-1z" />
          <path d="M12 4v11" />
          <path d="M3.5 19.5h17" stroke-width="2.5" />
        </Match>
        <Match when={props.name === 'search'}>
          <circle cx="11" cy="11" r="6" />
          <path d="m16 16 4 4" />
        </Match>
        <Match when={props.name === 'plus'}>
          <path d="M12 5v14M5 12h14" />
        </Match>
        <Match when={props.name === 'exit'}>
          <path d="M10 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h4M14 8l4 4-4 4M18 12H9" />
        </Match>
        <Match when={props.name === 'minimize'}>
          <path d="M7 16h10" />
        </Match>
        <Match when={props.name === 'maximize'}>
          <rect x="5" y="5" width="14" height="14" rx="3" />
          <path d="M5 9h14" />
        </Match>
        <Match when={props.name === 'restore'}>
          <rect x="4.5" y="9.5" width="10" height="10" rx="2.5" />
          <path d="M9.5 9.5V8A2.5 2.5 0 0 1 12 5.5h5A2.5 2.5 0 0 1 19.5 8v5a2.5 2.5 0 0 1-2.5 2.5h-2.5" />
        </Match>
        <Match when={props.name === 'close'}>
          <path d="m7 7 10 10M17 7 7 17" />
        </Match>
        <Match when={props.name === 'bell'}>
          <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z" />
          <path d="M10 20.5a2 2 0 0 0 4 0" />
        </Match>
        <Match when={props.name === 'sliders'}>
          <path d="M5 8h8M17 8h2M5 16h2M11 16h8" />
          <circle cx="15" cy="8" r="2" />
          <circle cx="9" cy="16" r="2" />
        </Match>
        <Match when={props.name === 'sun'}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
        </Match>
        <Match when={props.name === 'moon'}>
          <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z" />
        </Match>
        <Match when={props.name === 'system'}>
          <rect x="4" y="5" width="16" height="11" rx="2" />
          <path d="M9 20h6M12 16v4" />
        </Match>
        <Match when={props.name === 'windows'}>
          <rect x="3.5" y="8.5" width="11" height="10" rx="2" />
          <path d="M8 8.5V7a2 2 0 0 1 2-2h7.5a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-3" />
        </Match>
        <Match when={props.name === 'pin'}>
          <path d="M9 4h6l-1 5 3 3H7l3-3-1-5zM12 12v8" />
        </Match>
        <Match when={props.name === 'check'}>
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </Match>
        <Match when={props.name === 'globe'}>
          <circle cx="12" cy="12" r="8" />
          <path d="M4 12h16M12 4c2.5 2.3 3.5 5 3.5 8s-1 5.7-3.5 8c-2.5-2.3-3.5-5-3.5-8S9.5 6.3 12 4" />
        </Match>
        <Match when={props.name === 'chevron-up'}>
          <path d="m7 14 5-5 5 5" />
        </Match>
      </Switch>
    </svg>
  );
}

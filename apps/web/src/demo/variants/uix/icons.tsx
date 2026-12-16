/**
 * UIX's glyphs: inline SVG drawn for this kit, in `currentColor` on a
 * 24 px grid. Add glyphs here; never copy another product's icons. Macro's
 * modules keep Macro's own icons (`MacroIcon`).
 */
import { Match, Switch } from 'solid-js';

export type GlyphName =
  | 'today'
  | 'palette'
  | 'search'
  | 'plus'
  | 'exit'
  | 'minimize'
  | 'maximize'
  | 'restore'
  | 'close';

export function Glyph(props: { name: GlyphName }) {
  return (
    <svg
      class="ux-glyph"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <Switch>
        <Match when={props.name === 'today'}>
          <rect x="4" y="5" width="16" height="15" rx="3" />
          <path d="M4 10h16M9 3v4m6-4v4" />
        </Match>
        <Match when={props.name === 'palette'}>
          <path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7h2a4.1 4.1 0 0 0 4.1-4.1C20.5 6.9 16.7 3.5 12 3.5Z" />
          <circle cx="7.6" cy="11" r="1.1" />
          <circle cx="10.4" cy="7.4" r="1.1" />
          <circle cx="14.8" cy="7.6" r="1.1" />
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
          <path d="M6 12h12" />
        </Match>
        <Match when={props.name === 'maximize'}>
          <rect x="6" y="6" width="12" height="12" rx="2" />
        </Match>
        <Match when={props.name === 'restore'}>
          <rect x="5" y="9" width="10" height="10" rx="2" />
          <path d="M9 9V7a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-2" />
        </Match>
        <Match when={props.name === 'close'}>
          <path d="m7 7 10 10M17 7 7 17" />
        </Match>
      </Switch>
    </svg>
  );
}

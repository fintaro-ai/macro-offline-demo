/**
 * Kulisse's glyphs: inline SVG drawn for this kit, in `currentColor` on a
 * 24 px grid. Add glyphs here; never copy another product's icons. Macro's
 * modules keep Macro's own icons (`MacroIcon`).
 */
import { Match, Switch } from 'solid-js';

export type GlyphName =
  | 'today'
  | 'search'
  | 'plus'
  | 'exit'
  | 'minimize'
  | 'aside'
  | 'maximize'
  | 'restore'
  | 'close'
  | 'stage'
  | 'pair'
  | 'split'
  | 'dock'
  | 'page';

export function Glyph(props: { name: GlyphName }) {
  return (
    <svg
      class="ku-glyph"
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
        <Match when={props.name === 'aside'}>
          <path d="M5 5v14M19 12H9m4-4-4 4 4 4" />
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
        <Match when={props.name === 'stage'}>
          <path d="M3 18h18M7 18V8a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v10" />
          <path d="M3 8v10m18-10v10" />
        </Match>
        <Match when={props.name === 'pair'}>
          <rect x="4" y="5" width="7" height="14" rx="2" />
          <rect x="13" y="5" width="7" height="14" rx="2" />
        </Match>
        <Match when={props.name === 'split'}>
          <rect x="3" y="5" width="7" height="14" rx="2" />
          <rect x="14" y="5" width="7" height="14" rx="2" />
          <path d="M12 8v8" stroke-dasharray="2 2.5" />
        </Match>
        <Match when={props.name === 'dock'}>
          <rect x="3" y="14" width="18" height="5" rx="2.5" />
          <path d="M8 8h8" />
        </Match>
        <Match when={props.name === 'page'}>
          <path d="M7 4h7l4 4v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z" />
          <path d="M14 4v4h4" />
        </Match>
      </Switch>
    </svg>
  );
}

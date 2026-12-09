/**
 * Lotse's glyphs: inline SVG drawn for this kit, in `currentColor` on a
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
  | 'maximize'
  | 'restore'
  | 'close'
  | 'pilot'
  | 'send'
  | 'check'
  | 'undo'
  | 'redo'
  | 'hand'
  | 'eye'
  | 'panel'
  | 'dot'
  | 'activity'
  | 'overview'
  | 'desktop'
  | 'snapLeft'
  | 'snapRight'
  | 'tidy'
  | 'sliders';

export function Glyph(props: { name: GlyphName }) {
  return (
    <svg
      class="lo-glyph"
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
        <Match when={props.name === 'pilot'}>
          <path d="M12 3.5 19 18l-7-3.2L5 18z" />
          <path d="M12 14.8V20" />
        </Match>
        <Match when={props.name === 'send'}>
          <path d="M5 12h12M12 6l6 6-6 6" />
        </Match>
        <Match when={props.name === 'check'}>
          <path d="m6 12.5 4 4 8-9" />
        </Match>
        <Match when={props.name === 'undo'}>
          <path d="M8 6 4 10l4 4" />
          <path d="M4 10h9a5 5 0 0 1 0 10H8" />
        </Match>
        <Match when={props.name === 'redo'}>
          <path d="m16 6 4 4-4 4" />
          <path d="M20 10h-9a5 5 0 0 0 0 10h5" />
        </Match>
        <Match when={props.name === 'hand'}>
          <path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11m0-1V5a1.5 1.5 0 0 1 3 0v6m0-3a1.5 1.5 0 0 1 3 0v6.5A5.5 5.5 0 0 1 11.5 20h-1A5.5 5.5 0 0 1 6 15.5V13a1.5 1.5 0 0 1 2-1.4" />
        </Match>
        <Match when={props.name === 'eye'}>
          <path d="M3 12s3.4-6 9-6 9 6 9 6-3.4 6-9 6-9-6-9-6z" />
          <circle cx="12" cy="12" r="2.6" />
        </Match>
        <Match when={props.name === 'panel'}>
          <rect x="4" y="5" width="16" height="14" rx="3" />
          <path d="M14.5 5v14" />
        </Match>
        <Match when={props.name === 'dot'}>
          <circle cx="12" cy="12" r="3" fill="currentColor" />
        </Match>
        <Match when={props.name === 'activity'}>
          <path d="M10 7h9M10 12h9M10 17h9M5.5 7h.01M5.5 12h.01M5.5 17h.01" />
        </Match>
        <Match when={props.name === 'overview'}>
          <rect x="4" y="4" width="7" height="7" rx="2" />
          <rect x="13" y="4" width="7" height="7" rx="2" />
          <rect x="4" y="13" width="7" height="7" rx="2" />
          <rect x="13" y="13" width="7" height="7" rx="2" />
        </Match>
        <Match when={props.name === 'desktop'}>
          <rect x="3.5" y="4.5" width="17" height="11" rx="2.5" />
          <path d="M9 20h6M12 15.5V20" />
        </Match>
        <Match when={props.name === 'snapLeft'}>
          <rect x="4" y="5" width="16" height="14" rx="3" />
          <path d="M12 5v14" />
          <rect
            x="4"
            y="5"
            width="8"
            height="14"
            rx="3"
            fill="currentColor"
            fill-opacity="0.3"
            stroke="none"
          />
        </Match>
        <Match when={props.name === 'snapRight'}>
          <rect x="4" y="5" width="16" height="14" rx="3" />
          <path d="M12 5v14" />
          <rect
            x="12"
            y="5"
            width="8"
            height="14"
            rx="3"
            fill="currentColor"
            fill-opacity="0.3"
            stroke="none"
          />
        </Match>
        <Match when={props.name === 'tidy'}>
          <rect x="4" y="5" width="7" height="14" rx="2" />
          <rect x="13" y="5" width="7" height="6" rx="2" />
          <rect x="13" y="13" width="7" height="6" rx="2" />
        </Match>
        <Match when={props.name === 'sliders'}>
          <path d="M5 8h7M18 8h1M5 16h1M12 16h7" />
          <circle cx="15" cy="8" r="2" />
          <circle cx="9" cy="16" r="2" />
        </Match>
      </Switch>
    </svg>
  );
}

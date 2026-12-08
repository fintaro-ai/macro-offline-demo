/**
 * Werkbank's glyphs: inline SVG drawn for this kit, in `currentColor` on a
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
  | 'bench'
  | 'sliders'
  | 'stack'
  | 'more'
  | 'check'
  | 'sun'
  | 'moon'
  | 'auto';

export function Glyph(props: { name: GlyphName }) {
  return (
    <svg
      class="wb-glyph"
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
        <Match when={props.name === 'bench'}>
          <path d="M3.5 9.5h17M6 9.5V19m12-9.5V19M3.5 14.5h17" />
          <rect x="3.5" y="5" width="17" height="4.5" rx="1.5" />
        </Match>
        <Match when={props.name === 'sliders'}>
          <path d="M5 8h14M5 16h14" />
          <circle cx="9" cy="8" r="2.2" />
          <circle cx="15" cy="16" r="2.2" />
        </Match>
        <Match when={props.name === 'stack'}>
          <rect x="4.5" y="11" width="15" height="8" rx="2.5" />
          <path d="M7.5 8h9M9.5 5h5" />
        </Match>
        <Match when={props.name === 'more'}>
          <circle cx="6" cy="12" r="1.3" />
          <circle cx="12" cy="12" r="1.3" />
          <circle cx="18" cy="12" r="1.3" />
        </Match>
        <Match when={props.name === 'check'}>
          <path d="m6 12.5 4 4 8-9" />
        </Match>
        <Match when={props.name === 'sun'}>
          <circle cx="12" cy="12" r="3.6" />
          <path d="M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M17.7 6.3l-1.4 1.4M7.7 16.3l-1.4 1.4" />
        </Match>
        <Match when={props.name === 'moon'}>
          <path d="M18.5 14.5A7 7 0 0 1 9.5 5.5a7 7 0 1 0 9 9Z" />
        </Match>
        <Match when={props.name === 'auto'}>
          <circle cx="12" cy="12" r="7" />
          <path d="M12 5v14" />
          <path d="M12 8a4 4 0 0 1 0 8Z" fill="currentColor" />
        </Match>
      </Switch>
    </svg>
  );
}

export type DotKind = 'close' | 'minimize' | 'zoom';

/**
 * The tiny mark inside one of a window's three round buttons, drawn on an
 * 8 px grid: a cross, a bar, a pair of corner arrows.
 */
export function DotGlyph(props: { kind: DotKind; zoomed?: boolean }) {
  return (
    <svg
      class="wb-dot-glyph"
      viewBox="0 0 8 8"
      fill="none"
      stroke="currentColor"
      stroke-width="1.3"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <Switch>
        <Match when={props.kind === 'close'}>
          <path d="m2 2 4 4M6 2 2 6" />
        </Match>
        <Match when={props.kind === 'minimize'}>
          <path d="M2 4h4" />
        </Match>
        <Match when={props.kind === 'zoom' && !props.zoomed}>
          <path d="M2.2 5.8 5.8 2.2M3.4 2.2h2.4v2.4" />
        </Match>
        <Match when={props.kind === 'zoom' && props.zoomed}>
          <path d="M5.8 2.2 2.2 5.8M2.2 3.4v2.4h2.4" />
        </Match>
      </Switch>
    </svg>
  );
}

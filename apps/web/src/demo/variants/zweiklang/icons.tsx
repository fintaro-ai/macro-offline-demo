/**
 * Zweiklang's glyphs: inline SVG drawn for this kit, in `currentColor` on a
 * 24 px grid. Add glyphs here; never copy another product's icons. Macro's
 * modules keep Macro's own icons (`MacroIcon`).
 */
import { Match, Switch } from 'solid-js';

export type GlyphName =
  | 'today'
  | 'notes'
  | 'activity'
  | 'search'
  | 'plus'
  | 'exit'
  | 'close'
  | 'pin'
  | 'pinned'
  | 'column'
  | 'send'
  | 'attach'
  | 'step'
  | 'chevron'
  | 'bubble'
  | 'views'
  | 'frame'
  | 'moon'
  | 'sun'
  | 'auto'
  | 'trash'
  | 'check';

export function Glyph(props: { name: GlyphName }) {
  return (
    <svg
      class="zk-glyph"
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
        <Match when={props.name === 'notes'}>
          <path d="M7 4h7l4 4v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z" />
          <path d="M14 4v4h4M9 13h6M9 16h4" />
        </Match>
        <Match when={props.name === 'activity'}>
          <path d="M4 12h4l2.5-6 3 12 2.5-6H20" />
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
        <Match when={props.name === 'close'}>
          <path d="m7 7 10 10M17 7 7 17" />
        </Match>
        <Match when={props.name === 'pin'}>
          <path d="M9 4h6l-1 5 3 3v1H7v-1l3-3-1-5ZM12 13v7" />
        </Match>
        <Match when={props.name === 'pinned'}>
          <path
            d="M9 4h6l-1 5 3 3v1H7v-1l3-3-1-5ZM12 13v7"
            fill="currentColor"
          />
        </Match>
        <Match when={props.name === 'column'}>
          <rect x="4" y="5" width="16" height="14" rx="3" />
          <path d="M10 5v14" />
        </Match>
        <Match when={props.name === 'send'}>
          <path d="M12 19V6M6.5 11.5 12 6l5.5 5.5" />
        </Match>
        <Match when={props.name === 'attach'}>
          <path d="m18 11-6.5 6.5a4 4 0 0 1-5.7-5.7L13 4.6a2.6 2.6 0 0 1 3.7 3.7l-7 7a1.2 1.2 0 0 1-1.7-1.7L14 8" />
        </Match>
        <Match when={props.name === 'step'}>
          <path d="m6 8 4 4-4 4M12 17h6" />
        </Match>
        <Match when={props.name === 'chevron'}>
          <path d="m9 6 6 6-6 6" />
        </Match>
        <Match when={props.name === 'bubble'}>
          <path d="M5 6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-4 4v-4H7a2 2 0 0 1-2-2V6Z" />
        </Match>
        <Match when={props.name === 'views'}>
          <rect x="4" y="4" width="7" height="7" rx="2" />
          <rect x="13" y="4" width="7" height="7" rx="2" />
          <rect x="4" y="13" width="7" height="7" rx="2" />
          <rect x="13" y="13" width="7" height="7" rx="2" />
        </Match>
        <Match when={props.name === 'frame'}>
          <rect x="4" y="5" width="16" height="14" rx="3" />
          <path d="M4 9h16" />
        </Match>
        <Match when={props.name === 'moon'}>
          <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z" />
        </Match>
        <Match when={props.name === 'sun'}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
        </Match>
        <Match when={props.name === 'auto'}>
          <circle cx="12" cy="12" r="7.5" />
          <path d="M12 4.5v15" />
        </Match>
        <Match when={props.name === 'trash'}>
          <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" />
        </Match>
        <Match when={props.name === 'check'}>
          <path d="m6 12.5 4 4 8-9" />
        </Match>
      </Switch>
    </svg>
  );
}

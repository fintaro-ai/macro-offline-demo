/**
 * Warmthunder's line icons: 24×24, drawn with the stroke the kit's CSS sets
 * (`svg.wt-icon`). Inline, so the kit loads nothing from anywhere.
 */
import type { JSX } from 'solid-js';

// Each entry builds its nodes on every call: a JSX element is one DOM node,
// so a shared one would move to wherever the icon rendered last.
const PATHS = {
  brand: () => (
    <>
      <path d="m3 7 4.4 10.1a1.1 1.1 0 0 0 2 0L12 11M9 7l4.4 10.1a1.1 1.1 0 0 0 2 0L19.8 7" />
      <path d="m19 2-2 3h3l-2 3" />
    </>
  ),
  window: () => (
    <>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M3 9h18M6.5 6.5h.1M9.5 6.5h.1" />
    </>
  ),
  grid: () => (
    <>
      <rect x="3" y="3" width="7" height="7" rx="2" />
      <rect x="14" y="3" width="7" height="7" rx="2" />
      <rect x="3" y="14" width="7" height="7" rx="2" />
      <rect x="14" y="14" width="7" height="7" rx="2" />
    </>
  ),
  more: () => (
    <>
      <circle cx="5.5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="18.5" cy="12" r="1.6" />
    </>
  ),
  layers: () => <path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5" />,
  close: () => <path d="m6 6 12 12M6 18 18 6" />,
  minus: () => <path d="M5 12h14" />,
  plus: () => <path d="M12 5v14M5 12h14" />,
  expand: () => <path d="M14 4h6v6M20 4l-6 6M10 20H4v-6M4 20l6-6" />,
  contract: () => <path d="M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7" />,
  settings: () => (
    <>
      <path d="m10 3-.6 2.2-2 .9-2-.6-2 3.4L5 10.5v2.8l-1.6 1.6 2 3.4 2-.6 2 .9.6 2.4h4l.6-2.4 2-.9 2 .6 2-3.4-1.6-1.6v-2.8l1.6-1.6-2-3.4-2 .6-2-.9L14 3Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  sliders: () => (
    <>
      <path d="M4 7h5m4 0h7M4 17h9m4 0h3" />
      <circle cx="11" cy="7" r="2" />
      <circle cx="15" cy="17" r="2" />
    </>
  ),
  search: () => (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  arrow: () => <path d="M4 12h15m-6-6 6 6-6 6" />,
  chevron: () => <path d="m9 5 7 7-7 7" />,
  left: () => <path d="m15 5-7 7 7 7" />,
  history: () => <path d="M4 9a8 8 0 1 1-.5 6M4 4v5h5M12 7v5l3 2" />,
  undo: () => <path d="M8 5 3 10l5 5M3 10h10a7 7 0 0 1 7 7v2" />,
  redo: () => <path d="m16 5 5 5-5 5M21 10H11a7 7 0 0 0-7 7v2" />,
  check: () => <path d="m5 12 4 4L19 6" />,
  shield: () => (
    <>
      <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  moon: () => (
    <path d="M20 14.3A8.5 8.5 0 0 1 9.7 4a8.5 8.5 0 1 0 10.3 10.3Z" />
  ),
  sun: () => (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19" />
    </>
  ),
  motion: () => (
    <>
      <path d="M3 16C6 16 5 6 10 6s2 12 7 12 2-9 5-9M3 20h18" />
      <path d="m18.5 7 3.5 2-2 3" />
    </>
  ),
  split: () => (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <path d="M12 4v16" />
    </>
  ),
  info: () => (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7h.01" />
    </>
  ),
  exit: () => <path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" />,
  mail: () => (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m4 7 8 6 8-6" />
    </>
  ),
  document: () => (
    <>
      <path d="M6 3h8l4 4v14H6Z" />
      <path d="M14 3v4h4M9 12h6M9 16h6" />
    </>
  ),
  chat: () => <path d="M4 5h16v11H9l-5 4Z" />,
  calendar: () => (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2.5" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  tasks: () => (
    <>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  note: () => (
    <>
      <path d="M5 4h14v12l-4 4H5Z" />
      <path d="M15 20v-4h4M8 9h8M8 13h5" />
    </>
  ),
  agenda: () => (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
} satisfies Record<string, () => JSX.Element>;

export type IconName = keyof typeof PATHS;

export function Icon(props: { name: IconName; class?: string }) {
  return (
    <svg
      class={`wt-icon ${props.class ?? ''}`}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      {PATHS[props.name]()}
    </svg>
  );
}

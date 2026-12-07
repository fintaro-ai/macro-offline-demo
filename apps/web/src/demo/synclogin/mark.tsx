import { cn } from '@ui/utils/classname';

/** SyncLogin's mark: a ring around a dot, drawn in the current ink. */
export function SyncLoginMark(props: { class?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      class={cn('size-4 shrink-0', props.class)}
    >
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" stroke-width="2" />
      <circle cx="8" cy="8" r="2.5" fill="currentColor" />
    </svg>
  );
}

/** A fingerprint for passkey prompts; the icon set has none. */
export function PasskeyGlyph(props: { class?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      aria-hidden="true"
      class={cn('size-5 shrink-0', props.class)}
    >
      <path d="M12 11v3a8 8 0 0 1-1.2 4.2" />
      <path d="M8.5 7.6A5 5 0 0 1 17 11v1.5" />
      <path d="M7 11a5 5 0 0 1 .3-1.7" />
      <path d="M14.9 15.5A11 11 0 0 1 14 19" />
      <path d="M7 14.5a11 11 0 0 1-.6 3" />
      <path d="M4.5 9.5A8 8 0 0 1 19.6 8" />
    </svg>
  );
}

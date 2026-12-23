import { cn } from '@ui/utils/classname';

/** SyncLogin's own colours, the same on every brand and in both themes. */
const TILE = '#A3E635';
const LETTER = '#111411';

/** SyncLogin's mark: a lime tile with an S of two arcs that meet in its middle. */
export function SyncLoginMark(props: { class?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      class={cn('size-4 shrink-0', props.class)}
    >
      <rect width="24" height="24" rx="5.5" fill={TILE} />
      <path
        d="M15.2 7.44A3.4 3.4 0 1 0 12 12A3.4 3.4 0 1 1 8.8 16.56"
        stroke={LETTER}
        stroke-width="2.9"
      />
    </svg>
  );
}

/** SyncLogin's name as it writes it, beside the mark. */
export function SyncLoginWordmark(props: { class?: string }) {
  return (
    <span class={cn('font-normal text-ink', props.class)}>
      Sync<span class="font-semibold">Login</span>
    </span>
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

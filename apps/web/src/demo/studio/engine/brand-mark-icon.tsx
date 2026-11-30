import { type JSX, Show } from 'solid-js';
// Imported by path: demo builds point other imports of this module here
// (see `../vite-plugin.ts`), which must not include this one.
import { MacroMarkIcon as OriginalMacroMarkIcon } from '../../../features/onboarding/components/macro-mark-icon';
import BrandMark from './brand-mark';
import { appliedIdentity } from './identity';

/**
 * The mark keeps the brand's colour: the onboarding's accent picker tints
 * the glow around it, never the logo itself.
 */
const MARK_COLOR = 'var(--brand-primary, var(--color-ink))';

/**
 * The sign-in and onboarding mark (`MacroMarkIcon`) in demo builds: the
 * applied kit's mark, Macro's animated strokes otherwise. Its callers size
 * it for Macro's wide strokes inside a square tile; a square brand mark
 * fills about half of that tile instead.
 */
export function MacroMarkIcon(props: {
  style?: JSX.CSSProperties;
  class?: string;
}) {
  return (
    <Show
      when={appliedIdentity()}
      fallback={
        <OriginalMacroMarkIcon
          class={props.class}
          style={{ color: 'var(--color-ink)', ...props.style }}
        />
      }
    >
      <BrandMark
        aria-hidden="true"
        class={props.class}
        data-brand-mark=""
        style={{
          ...props.style,
          color: MARK_COLOR,
          width: '56%',
          height: '56%',
          'max-width': '3rem',
          'max-height': '3rem',
        }}
      />
    </Show>
  );
}

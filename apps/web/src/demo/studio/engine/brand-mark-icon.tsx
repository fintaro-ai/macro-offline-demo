import { type JSX, Show } from 'solid-js';
// Imported by path: demo builds point other imports of this module here
// (see `../vite-plugin.ts`), which must not include this one.
import { MacroMarkIcon as OriginalMacroMarkIcon } from '../../../features/onboarding/components/macro-mark-icon';
import BrandMark from './brand-mark';
import { appliedIdentity } from './identity';

/**
 * The sign-in and onboarding mark (`MacroMarkIcon`) in demo builds: the
 * applied kit's mark, Macro's animated strokes otherwise.
 */
export function MacroMarkIcon(props: {
  style?: JSX.CSSProperties;
  class?: string;
}) {
  return (
    <Show
      when={appliedIdentity()}
      fallback={
        <OriginalMacroMarkIcon class={props.class} style={props.style} />
      }
    >
      <BrandMark aria-hidden="true" class={props.class} style={props.style} />
    </Show>
  );
}

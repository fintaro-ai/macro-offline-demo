import { t } from '@app/lib/i18n';
import { For, Show } from 'solid-js';
import { workspaceShellName } from '../request';

/** The liquid drops in the core; colours come from `--workspace-drop-*`. */
const DROPS = [
  { drop: 'a', top: '0', left: '8%', size: '72%', opacity: 1 },
  { drop: 'b', bottom: '0', right: '4%', size: '62%', opacity: 0.85 },
  { drop: 'c', bottom: '8%', left: '0', size: '56%', opacity: 0.9 },
] as const;

/** The shell's glass sphere: a clear sphere with a liquid, glowing core. */
export function WorkspaceSphere(props: { size: number }) {
  return (
    <span
      class="workspace-sphere"
      style={{
        width: `${props.size}px`,
        height: `${props.size}px`,
        'font-size': `${props.size}px`,
      }}
      aria-hidden="true"
    >
      <span class="workspace-sphere-glass">
        <span class="workspace-sphere-core">
          <For each={DROPS}>
            {(drop) => (
              <span class="workspace-sphere-orbit">
                <span
                  class="workspace-sphere-drop"
                  data-drop={drop.drop}
                  style={{
                    top: 'top' in drop ? drop.top : undefined,
                    bottom: 'bottom' in drop ? drop.bottom : undefined,
                    left: 'left' in drop ? drop.left : undefined,
                    right: 'right' in drop ? drop.right : undefined,
                    width: drop.size,
                    height: drop.size,
                    opacity: drop.opacity,
                  }}
                />
              </span>
            )}
          </For>
          <span class="workspace-sphere-highlight" />
        </span>
        <span class="workspace-sphere-shine" />
      </span>
    </span>
  );
}

/**
 * The wordmark: the sphere and the letter-spaced name from the build or the
 * demo URL (`workspaceShellName`), else the default name.
 */
export function WorkspaceMark(props: { size?: number; text?: boolean }) {
  const size = () => props.size ?? 26;
  return (
    <span class="inline-flex items-center gap-2.5">
      <WorkspaceSphere size={size()} />
      <Show when={props.text !== false}>
        <span
          class="font-semibold text-ink"
          style={{
            'font-size': `${size() * 0.68}px`,
            'letter-spacing': '0.16em',
          }}
        >
          {workspaceShellName() ?? t('workspaceShell.defaultName')}
        </span>
      </Show>
    </span>
  );
}

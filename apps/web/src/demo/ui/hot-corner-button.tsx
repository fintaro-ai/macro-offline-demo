// The hot corner on the plain demo page: the launcher's Demo button fades in
// when a mouse enters a small zone at the bottom right (`hot-corner.ts`) and a
// click does what Alt+Shift+D does there. There is no element over the app:
// one document-level pointer listener tests the zone, and the button exists
// in the page only while it shows. With `pinned` (the GitHub Pages build,
// `DEMO_PAGES`) the same button stays at rest instead, and only a page that
// takes the corner (`data-demo-trigger-hidden`) hides it. Loaded lazily by
// `mount.tsx`.
import { t } from '@app/lib/i18n';
import PresentationIcon from '@icon/system/regular/presentation.svg';
import { Button, Tooltip } from '@ui';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import {
  createHotCorner,
  HOT_CORNER_FADE_MS,
  type HotCornerPhase,
  inHotCorner,
} from './hot-corner';
import './hot-corner.css';
import {
  createLauncherGuard,
  DEMO_LAUNCHER_HOTKEY,
  LAUNCHER_WAKE_MS,
  launcherPressOf,
} from './launcher';
import { openDemoToolsPage } from './launcher-hotkey';
import {
  createTriggerPlacement,
  measureTrigger,
  type TriggerPlacement,
  triggerStyle,
} from './trigger-placement';

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Keyboard focus keeps the button; a mouse click's focus does not. */
function focusIsVisible(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  try {
    return target.matches(':focus-visible');
  } catch {
    return true;
  }
}

export default function DemoHotCorner(props: { pinned?: boolean }) {
  if (props.pinned) return <PinnedDemoButton />;
  return <HoverDemoButton />;
}

/** The hot corner: the button shows while a mouse is in the zone. */
function HoverDemoButton() {
  const [phase, setPhase] = createSignal<HotCornerPhase>('hidden');
  const [placement, setPlacement] = createSignal<TriggerPlacement>({
    aboveDock: undefined,
  });

  const corner = createHotCorner({
    fadeMs: () => (prefersReducedMotion() ? 0 : HOT_CORNER_FADE_MS),
    onPhase: (next) => {
      // A page that fills the corner with its own chrome marks itself.
      if (next === 'shown' && phase() === 'hidden') {
        const measured = measureTrigger();
        setPlacement(measured);
        if (measured.hidden) {
          corner.reset();
          return;
        }
      }
      setPhase(next);
    },
  });

  onMount(() => {
    let near = false;
    const setNear = (next: boolean) => {
      if (next === near) return;
      near = next;
      corner.hold('zone', next);
    };
    const onMove = (event: PointerEvent) => {
      // Touch and pen never open it; a drag through the corner does not either.
      if (event.pointerType !== 'mouse') return;
      setNear(
        event.buttons === 0 &&
          inHotCorner(
            event.clientX,
            event.clientY,
            window.innerWidth,
            window.innerHeight
          )
      );
    };
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') setNear(false);
    };
    document.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    onCleanup(() => {
      document.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      corner.reset();
    });
  });

  return (
    <Show when={phase() !== 'hidden'}>
      <CornerButton
        placement={placement()}
        leaving={phase() === 'leaving'}
        onFocusHeld={(held) => corner.hold('focus', held)}
        onHover={(held) => corner.hold('button', held)}
        onPress={() => corner.hold('awake', false)}
        onWake={(awake) => corner.hold('awake', awake)}
      />
    </Show>
  );
}

/** The GitHub Pages build: the button stays at the bottom right at rest. */
function PinnedDemoButton() {
  const placement = createTriggerPlacement();
  return (
    <Show when={!placement().hidden}>
      <CornerButton placement={placement()} pinned />
    </Show>
  );
}

/**
 * The launcher's Demo button in the corner. A click does what Alt+Shift+D
 * does on the plain page, behind the launcher's dwell guard: a quick first
 * press only wakes it for the next one.
 */
function CornerButton(props: {
  placement: TriggerPlacement;
  pinned?: boolean;
  leaving?: boolean;
  onFocusHeld?: (held: boolean) => void;
  onHover?: (held: boolean) => void;
  onPress?: () => void;
  onWake?: (awake: boolean) => void;
}) {
  const guard = createLauncherGuard();
  let sleep: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(sleep));

  const press = (event: MouseEvent) => {
    clearTimeout(sleep);
    if (guard.press(launcherPressOf(event)) === 'open') {
      props.onPress?.();
      openDemoToolsPage();
      return;
    }
    props.onWake?.(true);
    sleep = setTimeout(() => props.onWake?.(false), LAUNCHER_WAKE_MS);
  };

  return (
    <div
      data-demo-hot-corner
      data-demo-hot-corner-pinned={props.pinned ? '' : undefined}
      data-leaving={props.leaving ? '' : undefined}
      class="fixed z-float"
      style={{
        ...triggerStyle(props.placement),
        '--demo-hot-corner-fade': `${HOT_CORNER_FADE_MS}ms`,
      }}
      onFocusIn={(event) => {
        if (focusIsVisible(event.target)) props.onFocusHeld?.(true);
      }}
      onFocusOut={() => props.onFocusHeld?.(false)}
    >
      <Tooltip
        label={t('demo.shellMenuItem')}
        shortcut={DEMO_LAUNCHER_HOTKEY}
        placement="left"
        as="span"
      >
        <Button
          variant="secondary"
          size="icon-sm"
          aria-label={t('demo.shellTriggerLabel')}
          aria-haspopup="dialog"
          onPointerEnter={() => {
            guard.enter();
            props.onHover?.(true);
          }}
          onPointerLeave={() => {
            guard.leave();
            props.onHover?.(false);
          }}
          onClick={press}
        >
          <PresentationIcon class="size-4 shrink-0" />
        </Button>
      </Tooltip>
    </div>
  );
}

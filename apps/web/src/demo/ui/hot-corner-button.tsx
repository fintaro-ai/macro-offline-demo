// The hot corner on the plain demo page: the launcher's Demo button fades in
// when a mouse enters a small zone at the bottom right (`hot-corner.ts`) and a
// click does what Alt+Shift+D does there. There is no element over the app:
// one document-level pointer listener tests the zone, and the button exists
// in the page only while it shows. Loaded lazily by `mount.tsx`.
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

export default function DemoHotCorner() {
  const [phase, setPhase] = createSignal<HotCornerPhase>('hidden');
  const [placement, setPlacement] = createSignal<TriggerPlacement>({
    aboveDock: undefined,
  });
  const guard = createLauncherGuard();
  let sleep: ReturnType<typeof setTimeout> | undefined;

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
      clearTimeout(sleep);
      corner.reset();
    });
  });

  const press = (event: MouseEvent) => {
    clearTimeout(sleep);
    if (guard.press(launcherPressOf(event)) === 'open') {
      corner.hold('awake', false);
      openDemoToolsPage();
      return;
    }
    // A quick first press only wakes the button; the next one opens.
    corner.hold('awake', true);
    sleep = setTimeout(() => corner.hold('awake', false), LAUNCHER_WAKE_MS);
  };

  return (
    <Show when={phase() !== 'hidden'}>
      <div
        data-demo-hot-corner
        data-leaving={phase() === 'leaving' ? '' : undefined}
        class="fixed z-float"
        style={{
          ...triggerStyle(placement()),
          '--demo-hot-corner-fade': `${HOT_CORNER_FADE_MS}ms`,
        }}
        onFocusIn={(event) => {
          if (focusIsVisible(event.target)) corner.hold('focus', true);
        }}
        onFocusOut={() => corner.hold('focus', false)}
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
              corner.hold('button', true);
            }}
            onPointerLeave={() => {
              guard.leave();
              corner.hold('button', false);
            }}
            onClick={press}
          >
            <PresentationIcon class="size-4 shrink-0" />
          </Button>
        </Tooltip>
      </div>
    </Show>
  );
}

import {
  createSignal,
  ErrorBoundary,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { ScreenSketch } from '../../components/screen-sketch';
import type { ScreenId } from '../../core/nav';
import { WorkspacePreviewContext } from '../../primitives/preview';
import { hasWorkspacePage, WorkspacePage } from '../pages';

/** How long a miniature waits after mounting before it covers the sketch. */
const SETTLE_MS = 900;

/**
 * A workspace page as a miniature: the real page laid out at `virtual` px
 * wide and scaled down, inert, over a drawn sketch of the screen that stays
 * while the page is missing, loading or fails. Pages read
 * `useIsWorkspacePreview()` and do not poll in here.
 */
export function PagePreview(props: {
  page: string;
  screen: ScreenId;
  width: number;
  height: number;
  virtual: number;
  load: boolean;
  variant: 'glut' | 'nacht';
  /** Padding of the sketch, in Tailwind spacing (the switcher's cards use more). */
  sketchPadding?: 'p-2' | 'p-4';
}) {
  const scale = () => props.width / props.virtual;
  const [shown, setShown] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const live = () => shown() && !failed();
  return (
    <div class="relative size-full overflow-hidden">
      <div
        class={`ws-stage-platzhalter ${props.variant} absolute inset-0 transition-opacity duration-500 ${props.sketchPadding ?? 'p-2'}`}
        classList={{ 'opacity-0': live(), 'opacity-100': !live() }}
        aria-hidden="true"
      >
        <ScreenSketch id={props.screen} />
      </div>
      <Show when={props.load && hasWorkspacePage(props.page)}>
        <div
          inert
          aria-hidden="true"
          data-ws-preview=""
          ref={(el) => {
            settleWhenLoaded(el, () => setShown(true));
            // Unloaded again: the sketch comes back until the page has settled anew
            onCleanup(() => setShown(false));
          }}
          class="ws-preview-ground pointer-events-none absolute top-0 left-0 origin-top-left overflow-hidden transition-opacity duration-500 @container"
          classList={{ 'opacity-100': live(), 'opacity-0': !live() }}
          style={{
            width: `${props.virtual}px`,
            height: `${props.height / scale()}px`,
            transform: `scale(${scale()})`,
          }}
        >
          <ErrorBoundary fallback={<Failed onFailed={() => setFailed(true)} />}>
            <WorkspacePreviewContext.Provider value={true}>
              <WorkspacePage id={props.page} />
            </WorkspacePreviewContext.Provider>
          </ErrorBoundary>
        </div>
      </Show>
    </div>
  );
}

/** The page failed: the sketch stays. Set once mounted, not while rendering. */
function Failed(props: { onFailed: () => void }) {
  onMount(props.onFailed);
  return null;
}

/**
 * Calls `onSettled` a moment after the page's content is in `el`. The page's
 * own Suspense inserts nothing until the page and its first data have loaded,
 * so the first element in `el` marks the page as loaded; the wait starts then.
 */
function settleWhenLoaded(el: HTMLElement, onSettled: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const observer = new MutationObserver(() => start());
  const start = () => {
    if (timer !== undefined || !el.firstElementChild) return;
    observer.disconnect();
    timer = setTimeout(onSettled, SETTLE_MS);
  };
  observer.observe(el, { childList: true });
  start();
  onCleanup(() => {
    observer.disconnect();
    clearTimeout(timer);
  });
}

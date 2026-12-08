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
          class="ws-preview-ground pointer-events-none absolute top-0 left-0 origin-top-left overflow-hidden transition-opacity duration-500 @container"
          classList={{ 'opacity-100': live(), 'opacity-0': !live() }}
          style={{
            width: `${props.virtual}px`,
            height: `${props.height / scale()}px`,
            transform: `scale(${scale()})`,
          }}
        >
          <ErrorBoundary
            fallback={() => {
              setFailed(true);
              return null;
            }}
          >
            <WorkspacePreviewContext.Provider value={true}>
              <WorkspacePage id={props.page} />
              <Settled onSettled={() => setShown(true)} />
            </WorkspacePreviewContext.Provider>
          </ErrorBoundary>
        </div>
      </Show>
    </div>
  );
}

function Settled(props: { onSettled: () => void }) {
  onMount(() => {
    const timer = setTimeout(props.onSettled, SETTLE_MS);
    onCleanup(() => clearTimeout(timer));
  });
  return null;
}

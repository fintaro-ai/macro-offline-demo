/**
 * A Warmthunder native view (board, notes, agenda) as a window of the
 * floating Macro frame: the pane behind `/wt-native/<view>`
 * (`native-route.ts`). It runs inside the frame's own Macro app, so it
 * reads the in-frame world directly: its backend is Macro's API over the
 * frame's demo network, and it reads again whenever the frame's demo store
 * changes (a write here, in Mail's window or from the page's bridge).
 *
 * The page's tokens (accent, surfaces, fonts) and colour scheme reach it
 * from the frame element, which inherits them from the kit's root: they are
 * copied onto the window's root and follow every change.
 */
import { t } from '@app/lib/i18n';
import { useSplitPanelOrThrow } from '@components/app/split-layout/layoutUtils';
import { toast } from '@core/component/Toast/Toast';
import { debounce } from '@core/util/debounce';
import { createSignal, onCleanup, onMount } from 'solid-js';
import { getDemoStore } from '../../store/current';
import { frameElementScheme } from '../kit/float/frame-surface';
import { nativeTab, type WtNativeView } from './catalog';
import { httpTransport } from './data/http-transport';
import { createMacroBackend } from './data/macro-backend';
import { NativeView } from './native-views';

/** The page tokens a native window copies from its frame element. */
const PAGE_TOKENS = [
  '--accent',
  '--accent-ink',
  '--ink',
  '--muted',
  '--surface-ink',
  '--surface-card',
  '--wt-font-body',
] as const;

/** A burst of store writes reads again once. */
const READ_AGAIN_MS = 120;

type PageLook = { theme: 'light' | 'dark'; tokens: Record<string, string> };

/** The page's scheme and tokens as its frame element computes them. */
function readPageLook(): PageLook {
  const scheme = frameElementScheme(window);
  const theme =
    scheme === 'dark' ||
    (!scheme && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
      ? 'dark'
      : 'light';
  const tokens: Record<string, string> = {};
  let owner: Element | null = null;
  try {
    owner = window.frameElement;
  } catch {
    owner = null;
  }
  const style = owner?.ownerDocument.defaultView?.getComputedStyle(owner);
  for (const token of PAGE_TOKENS) {
    const value = style?.getPropertyValue(token).trim();
    if (value) tokens[token] = value;
  }
  return { theme, tokens };
}

const sameLook = (a: PageLook, b: PageLook) =>
  a.theme === b.theme && JSON.stringify(a.tokens) === JSON.stringify(b.tokens);

function NativeWindow(props: { view: WtNativeView }) {
  const panel = useSplitPanelOrThrow();
  const tab = nativeTab(props.view);
  const [look, setLook] = createSignal(readPageLook(), { equals: sameLook });
  const [revision, setRevision] = createSignal(0);
  const backend = createMacroBackend(httpTransport());
  const bump = () => setRevision((value) => value + 1);

  onMount(() => {
    if (tab) panel.handle.setDisplayName(t(tab.nameKey));
    // The frame copies the page's scheme onto its root (`frame-surface.ts`):
    // a change there is a theme or accent change on the page.
    const observer = new MutationObserver(() => setLook(readPageLook()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style', 'class', 'data-theme'],
    });
    onCleanup(() => observer.disconnect());
  });

  // Created under the component's owner, so it is cleared with it.
  const readAgain = debounce(bump, READ_AGAIN_MS);
  onCleanup(getDemoStore().on(() => readAgain()));

  return (
    <div
      class="wt-native-window"
      data-wt-native-window={props.view}
      data-theme={look().theme}
      style={look().tokens}
    >
      <NativeView
        view={props.view}
        backend={backend}
        revision={revision}
        changed={bump}
        notify={(text) => toast.success(text)}
      />
    </div>
  );
}

export function WtNativeBoardWindow() {
  return <NativeWindow view="board" />;
}

export function WtNativeNotesWindow() {
  return <NativeWindow view="notes" />;
}

export function WtNativeAgendaWindow() {
  return <NativeWindow view="agenda" />;
}

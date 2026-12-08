import { useSplitPanel } from '@components/app/split-layout/layoutUtils';
import {
  createContext,
  createEffect,
  type JSX,
  on,
  onCleanup,
  useContext,
} from 'solid-js';
import { createStore, produce, unwrap } from 'solid-js/store';
import {
  applyBrandKit,
  type BrandKit,
  type BrandStudio,
  type CvdKind,
  isOriginalKit,
  setCvdSimulation,
  setReducedMotionSimulation,
  setTextScale,
  showKitStyle,
  showOriginalFontPreview,
  useBrandStudio,
} from '../engine';
import { readDrafts, writeDrafts } from '../engine/draft';
import type { FontRef } from '../engine/types';
import {
  createPreviewOpener,
  type PaneTarget,
  type PreviewResult,
  type PreviewTarget,
  previewContent,
} from './preview';

/** What the studio simulates over the whole app while it is open. */
export type Simulations = {
  cvd: CvdKind | null;
  reducedMotion: boolean;
  /** 1 is the browser's own size. */
  textScale: number;
};

/** A kit font role the font browser previews and picks for. */
export type FontRole = 'heading' | 'body' | 'mono';

/** A family shown for a moment over the whole app, not yet in the kit. */
export type FontPreview = { role: FontRole; ref: FontRef };

/** The kit with one role's font replaced. */
export function withFont(
  kit: BrandKit,
  role: FontRole,
  ref: FontRef
): BrandKit {
  return { ...kit, typography: { ...kit.typography, [role]: ref } };
}

/** A document the studio wrote into the demo during this visit. */
export type CreatedDocument = { id: string; name: string };

export type StudioUi = {
  studio: BrandStudio;
  /** The kit the studio edits: the applied one, with its draft when it has one. */
  kit(): BrandKit;
  /** The applied kit as saved, before the draft's changes. */
  savedKit(): BrandKit;
  /** What the page shows: `kit()` with the font browser's preview, if any. */
  shownKit(): BrandKit;
  /**
   * Shows `ref` for `role` over the whole app at once (the page's kit
   * stylesheet only, `showKitStyle`; over Original Macro only that role's
   * font, `showOriginalFontPreview`), or, with `undefined`, the kit's own
   * font again. Never saved.
   */
  previewFont(role: FontRole, ref: FontRef | undefined): void;
  fontPreview(): FontPreview | undefined;
  /** False for Original Macro, which is the app as it ships. */
  editable(): boolean;
  /**
   * Changes the applied kit's draft. The page and the device frames show the
   * draft live; other tabs and the next boot keep the saved kit until
   * `applyDraft`.
   */
  edit(change: (kit: BrandKit) => BrandKit): void;
  /** Whether the applied kit has changes not applied yet. */
  hasDraft(): boolean;
  /** Saves the draft as the kit: every tab and the next boot show it. */
  applyDraft(): void;
  /** Drops the draft; the page shows the saved kit again. */
  discardDraft(): void;
  /** True while the page shows the saved kit instead of the draft (before/after). */
  showingBefore(): boolean;
  setShowingBefore(before: boolean): void;
  simulations: Simulations;
  setCvd(kind: CvdKind | null): void;
  setReducedMotion(on: boolean): void;
  setTextScale(scale: number): void;
  resetSimulations(): void;
  createdDocuments: readonly CreatedDocument[];
  rememberDocument(document: CreatedDocument): void;
  /** What the device frames show. */
  deviceTarget(): PreviewTarget;
  setDeviceTarget(target: PreviewTarget): void;
  /** Opens a real view in the split beside the studio (reused on the next call). */
  openPreview(target: PaneTarget): { result: PreviewResult; missing: boolean };
  /** Opens a document the studio created, beside the studio. */
  openDocument(id: string): { result: PreviewResult };
};

const StudioUiContext = createContext<StudioUi>();

type StudioUiState = {
  simulations: Simulations;
  createdDocuments: CreatedDocument[];
  deviceTarget: PreviewTarget;
  /** Unapplied edits, by kit id (kept in localStorage, `engine/draft.ts`). */
  drafts: Record<string, BrandKit>;
  showingBefore: boolean;
  fontPreview: FontPreview | undefined;
};

/**
 * The studio's own state for one visit: the document-wide simulations it
 * switched on (reset when the studio closes, so they never outlive it) and
 * the documents it created. Kits and their edits live in the engine's
 * `BrandStudioProvider`, which the whole demo shares.
 */
export function StudioUiProvider(props: { children: JSX.Element }) {
  const studio = useBrandStudio();
  const [state, setState] = createStore<StudioUiState>({
    simulations: { cvd: null, reducedMotion: false, textScale: 1 },
    createdDocuments: [],
    deviceTarget: 'home',
    drafts: readDrafts(),
    showingBefore: false,
    fontPreview: undefined,
  });
  const panel = useSplitPanel();
  const openBeside = createPreviewOpener(() => panel?.handle);

  const resetSimulations = () => {
    setCvdSimulation(null);
    setReducedMotionSimulation(false);
    setTextScale(1);
    setState('simulations', { cvd: null, reducedMotion: false, textScale: 1 });
  };
  onCleanup(resetSimulations);

  const draftOf = (kit: BrandKit) => state.drafts[kit.id];
  const currentKit = () => {
    const saved = studio.activeKit();
    return draftOf(saved) ?? saved;
  };
  // What the page shows: the draft, or the saved kit while "before" is held.
  // Never saved as the boot snapshot (`persist: false`).
  const showOnPage = () => {
    const saved = studio.activeKit();
    const shown = state.showingBefore ? saved : currentKit();
    applyBrandKit(unwrap(shown), { fonts: studio.fonts(), persist: false });
  };
  const shownKit = () => {
    const preview = state.fontPreview;
    const kit = currentKit();
    return preview ? withFont(kit, preview.role, preview.ref) : kit;
  };
  // Drops a preview without touching the page; the caller applies what follows.
  const forgetPreview = () => {
    if (state.fontPreview) setState('fontPreview', undefined);
  };
  const saveDrafts = () => writeDrafts(structuredClone(unwrap(state.drafts)));
  const dropDraft = (id: string) => {
    setState(
      produce((draft) => {
        delete draft.drafts[id];
        draft.showingBefore = false;
      })
    );
    saveDrafts();
  };

  // A kit picked (or the studio opened on a kit with a draft) shows with its
  // draft. Applying a kit is the page's external state, not derived here. A
  // microtask lets the store finish applying the saved kit first.
  createEffect(
    on(
      () => [studio.state.status, studio.activeKit().id] as const,
      ([status, id]) => {
        setState('showingBefore', false);
        forgetPreview();
        if (status !== 'ready' || !state.drafts[id]) return;
        queueMicrotask(() => {
          if (studio.activeKit().id === id && state.drafts[id]) showOnPage();
        });
      }
    )
  );
  // Closing the studio leaves the app as saved; the draft waits for the next visit.
  onCleanup(() => {
    if (draftOf(studio.activeKit()) || state.fontPreview) {
      applyBrandKit(studio.activeKit(), {
        fonts: studio.fonts(),
        persist: false,
      });
    }
  });

  const ui: StudioUi = {
    studio,
    kit: currentKit,
    savedKit: () => studio.activeKit(),
    shownKit,
    fontPreview: () => state.fontPreview,
    previewFont: (role, ref) => {
      if (!ref && !state.fontPreview) return;
      setState(
        produce((draft) => {
          draft.fontPreview = ref ? { role, ref } : undefined;
          draft.showingBefore = false;
        })
      );
      // Original Macro has no kit stylesheet: only the previewed font shows.
      if (isOriginalKit(studio.activeKit())) {
        showOriginalFontPreview(unwrap(shownKit()), ref ? role : undefined, {
          fonts: studio.fonts(),
        });
        return;
      }
      showKitStyle(unwrap(shownKit()), { fonts: studio.fonts() });
    },
    editable: () => !isOriginalKit(studio.activeKit()),
    edit: (change) => {
      const saved = studio.activeKit();
      if (isOriginalKit(saved)) return;
      const base = structuredClone(unwrap(currentKit()));
      const next: BrandKit = {
        ...change(base),
        id: saved.id,
        updatedAt: new Date().toISOString(),
      };
      setState(
        produce((draft) => {
          draft.drafts[saved.id] = next;
          draft.showingBefore = false;
          draft.fontPreview = undefined;
        })
      );
      saveDrafts();
      showOnPage();
    },
    hasDraft: () => draftOf(studio.activeKit()) !== undefined,
    applyDraft: () => {
      const saved = studio.activeKit();
      const draft = draftOf(saved);
      if (!draft) return;
      const kit = structuredClone(unwrap(draft));
      forgetPreview();
      dropDraft(saved.id);
      // The store saves the kit and applies it with the boot snapshot.
      studio.update(saved.id, () => kit);
    },
    discardDraft: () => {
      const saved = studio.activeKit();
      if (!draftOf(saved)) return;
      forgetPreview();
      dropDraft(saved.id);
      showOnPage();
    },
    showingBefore: () => state.showingBefore,
    setShowingBefore: (before) => {
      if (!draftOf(studio.activeKit())) return;
      forgetPreview();
      setState('showingBefore', before);
      showOnPage();
    },
    simulations: state.simulations,
    setCvd: (kind) => {
      setCvdSimulation(kind);
      setState('simulations', 'cvd', kind);
    },
    setReducedMotion: (on) => {
      setReducedMotionSimulation(on);
      setState('simulations', 'reducedMotion', on);
    },
    setTextScale: (scale) => {
      setTextScale(scale);
      setState('simulations', 'textScale', scale);
    },
    resetSimulations,
    get createdDocuments() {
      return state.createdDocuments;
    },
    rememberDocument: (document) => {
      setState('createdDocuments', (documents) => [
        document,
        ...documents.filter((existing) => existing.id !== document.id),
      ]);
    },
    deviceTarget: () => state.deviceTarget,
    setDeviceTarget: (target) => setState('deviceTarget', target),
    openPreview: (target) => {
      const { content, missing } = previewContent(target);
      return { result: openBeside(content), missing };
    },
    openDocument: (id) => ({ result: openBeside({ type: 'md', id }) }),
  };

  return (
    <StudioUiContext.Provider value={ui}>
      {props.children}
    </StudioUiContext.Provider>
  );
}

/** The studio's state; throws outside `StudioUiProvider`. */
export function useStudioUi(): StudioUi {
  const ui = useContext(StudioUiContext);
  if (!ui) throw new Error('useStudioUi needs a StudioUiProvider above it');
  return ui;
}

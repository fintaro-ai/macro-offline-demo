import { useSplitPanel } from '@components/app/split-layout/layoutUtils';
import { createContext, type JSX, onCleanup, useContext } from 'solid-js';
import { createStore } from 'solid-js/store';
import {
  type BrandKit,
  type BrandStudio,
  type CvdKind,
  isOriginalKit,
  setCvdSimulation,
  setReducedMotionSimulation,
  setTextScale,
  useBrandStudio,
} from '../engine';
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

/** A document the studio wrote into the demo during this visit. */
export type CreatedDocument = { id: string; name: string };

export type StudioUi = {
  studio: BrandStudio;
  /** The kit the studio edits: always the applied one. */
  kit(): BrandKit;
  /** False for Original Macro, which is the app as it ships. */
  editable(): boolean;
  /** Changes the applied kit; the app follows live. */
  edit(change: (kit: BrandKit) => BrandKit): void;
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

  const ui: StudioUi = {
    studio,
    kit: () => studio.activeKit(),
    editable: () => !isOriginalKit(studio.activeKit()),
    edit: (change) => {
      const kit = studio.activeKit();
      if (isOriginalKit(kit)) return;
      studio.update(kit.id, change);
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

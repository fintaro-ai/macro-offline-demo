// The live agent's effects: everything that makes its work easy to follow
// beyond the cursor and the bubble. Mounted once inside the agent's layer
// (`ui/agent-layer.tsx`), below the controls and the cursor. It only reads
// the agent's state and the cues scripts raise; it performs nothing.
import {
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  Show,
} from 'solid-js';
import { watchTakeover } from '../runtime/takeover';
import { showState } from '../show/state';
import { useLiveAgent } from '../ui/context';
import { Callout } from './callout';
import { CaptionBar } from './caption-bar';
import { ChapterCardView } from './chapter-card';
import { fxCues } from './cues';
import { CursorFx } from './cursor-fx';
import { foldSummary, fxDock, openSummary } from './dock';
import {
  calloutPlacement,
  focusCutout,
  focusMark,
  labelPlacement,
} from './geometry';
import { KeysView } from './keys-view';
import { Gain, ResultPulse, Spotlight } from './spotlight';
import { finishedSummary, summaryHoldMs } from './summary';
import { createFxTracking } from './tracking';
import { traitsOf, verbFor } from './verb';
import './fx.css';

/** The arrow and its name tag, from the cursor's point: the verb keeps clear. */
const CURSOR_FOOTPRINT = { left: -6, top: -6, width: 120, height: 56 };

export function AgentFx() {
  const agent = useLiveAgent();
  const stage = agent.stage.state;
  const run = () => agent.state.run;
  const status = () => run()?.status;
  const running = () => status() === 'running';
  const live = () =>
    running() || status() === 'paused' || status() === 'takeover';
  // The run is over and its bar still offers it again.
  const finished = () => run() !== undefined && !live();

  const [root, setRoot] = createSignal<HTMLElement>();
  const [caption, setCaption] = createSignal<HTMLElement>();
  const [label, setLabel] = createSignal<HTMLElement>();
  const [calloutRef, setCalloutRef] = createSignal<HTMLElement>();

  // When the cursor last moved: read by the frame loop, never rendered.
  let movedAt = performance.now();

  createEffect(
    on(
      () => [stage.x, stage.y],
      () => {
        movedAt = performance.now();
      },
      { defer: true }
    )
  );

  const summary = createMemo(() => finishedSummary(agent));

  // A finished run sums itself up beside its bar, for as long as it takes
  // to read. Then, or as soon as the visitor does anything on the page, the
  // summary folds into the bar and the page is the visitor's again.
  createEffect(
    on(
      () => status() === 'done',
      (done) => {
        const shown = done ? summary() : undefined;
        if (!shown) {
          foldSummary();
          return;
        }

        openSummary();
        const timer = setTimeout(foldSummary, summaryHoldMs(shown));
        const unwatch = watchTakeover(foldSummary);
        onCleanup(() => {
          clearTimeout(timer);
          unwatch();
        });
      }
    )
  );
  const openedSummary = () => (fxDock.summaryOpen ? summary() : undefined);

  const layout = createFxTracking({
    active: () => stage.visible || live() || finished(),
    finished,
    layer: () => root()?.parentElement ?? undefined,
    caption,
    label,
    callout: calloutRef,
    intent: () => stage.intent,
    bubbleHidden: () => bubbleHidden(),
    focused: () => (stage.focus ? agent.stage.focused() : undefined),
    result: () => fxCues.result?.element,
    gain: () => fxCues.gain?.element,
    carried: () => fxCues.carried,
    typing: () => stage.typing,
    cursor: () => ({ x: stage.x, y: stage.y, movedAt }),
  });

  // The spotlight is the agent's: it steps back while the visitor has the
  // screen (pause, takeover) and while a card covers it.
  const spotlit = () =>
    running() && stage.visible && stage.focus !== undefined && !fxCues.card;
  // Where the work is on a target too large to frame: the caret while
  // typing, else the cursor (`focusMark` checks that it is on the target).
  const anchor = () =>
    layout.caret
      ? { x: layout.caret.left, y: layout.caret.top + layout.caret.height / 2 }
      : { x: stage.x, y: stage.y };
  const cutout = createMemo(() => {
    if (!spotlit() || !layout.focus) return undefined;
    return focusCutout(layout.focus, layout.viewport, anchor());
  });
  // A ring stands for a large target: dimming all but a dot says nothing.
  // A show has the camera for that, and light around its window.
  const dim = () => cutout()?.ring === false && !showState.on;
  const resultMark = createMemo(() => {
    if (!layout.result) return undefined;
    return focusMark(layout.result, layout.viewport, {
      x: stage.x,
      y: stage.y,
    });
  });
  // Read again whenever the agent turns to another element.
  const traits = createMemo(
    on(
      () => layout.focusId,
      () => traitsOf(agent.stage.focused())
    )
  );
  const verb = () =>
    verbFor(
      {
        typing: stage.typing,
        dragging: fxCues.carried !== undefined,
        intent: stage.intent,
        touch: stage.kind === 'touch',
      },
      traits()
    );
  const labelPlace = createMemo(() => {
    const around = cutout();
    if (!around || !layout.label) return undefined;

    const cursor = {
      ...CURSOR_FOOTPRINT,
      left: stage.x + CURSOR_FOOTPRINT.left,
      top: stage.y + CURSOR_FOOTPRINT.top,
    };
    const keepClear = layout.bubble ? [cursor, layout.bubble] : [cursor];
    return labelPlacement(around, layout.label, layout.viewport, keepClear);
  });

  // The step's callout: beside the cut-out, clear of the verb, the cursor
  // and the bubble, never on the caption bar, the controls or the phone's
  // dock, and only while the agent itself works. It yields to the caption
  // bar rather than moving it, so the narration does not jump per step.
  const calloutText = () => (spotlit() ? stage.callout : undefined);
  const calloutPlace = createMemo(() => {
    const around = cutout();
    if (!around || !calloutText() || !layout.callout) return undefined;

    const cursor = {
      ...CURSOR_FOOTPRINT,
      left: stage.x + CURSOR_FOOTPRINT.left,
      top: stage.y + CURSOR_FOOTPRINT.top,
    };
    const label = labelPlace();
    const keepClear = [
      cursor,
      ...(layout.bubble ? [layout.bubble] : []),
      ...(label && layout.label ? [{ ...layout.label, ...label }] : []),
    ];
    return calloutPlacement(
      around,
      layout.callout,
      layout.viewport,
      keepClear,
      layout.calloutBlocked
    );
  });

  const scene = () => agent.state.scenes[run()?.sceneIndex ?? 0];
  // The rail shows the chapter that plays; a command's scenes are one group.
  const chapterScenes = createMemo(() => {
    const chapterId = scene()?.chapterId;
    return agent.state.scenes.filter((entry) => entry.chapterId === chapterId);
  });
  const currentInChapter = () =>
    chapterScenes().findIndex((entry) => entry.id === scene()?.id);
  const progress = () => {
    const count = run()?.stepCount ?? 0;
    return count > 0 ? (run()?.stepIndex ?? 0) / count : 0;
  };

  // A tour or chapter is narrated in the agent's call window while it runs
  // (`ui/explain-window.tsx`): the caption bar then carries only the recap
  // chip and the keys, and the finished run's summary. A request the agent
  // carries out keeps its short answers in the bubble beside the cursor.
  const narrated = () => agent.state.mode !== 'command';
  // The narration leaves with the agent: a visitor who took over has the
  // page, and after the run only its summary speaks, until it folds.
  const narrating = () => running() || status() === 'paused';
  // A show's figure says and sums up everything itself (`../show/`).
  const captioned = () =>
    (narrating() || openedSummary() !== undefined) &&
    !fxCues.card &&
    !showState.on;
  const handedOver = () => status() === 'takeover' || status() === 'done';
  const bubbleHidden = () => narrated() && (captioned() || handedOver());

  return (
    <div
      ref={setRoot}
      data-demo-fx
      data-captioned={bubbleHidden() ? '' : undefined}
      data-card={fxCues.card ? '' : undefined}
      aria-hidden="true"
    >
      <Spotlight
        live={running()}
        cutout={cutout()}
        dim={dim()}
        targetId={layout.focusId}
        verb={verb()}
        label={labelPlace()}
        labelRef={setLabel}
      />
      <Callout
        text={calloutText()}
        place={calloutPlace()}
        ref={setCalloutRef}
      />
      <ResultPulse id={fxCues.result?.id} box={resultMark()} />
      <Gain
        id={fxCues.gain?.id}
        amount={fxCues.gain?.amount ?? 0}
        box={layout.gain}
      />
      <Show when={stage.visible && !fxCues.card}>
        <CursorFx
          x={stage.x}
          y={stage.y}
          kind={stage.kind}
          presses={stage.presses}
          aiming={
            running() &&
            stage.intent === 'press' &&
            stage.focus !== undefined &&
            !stage.typing &&
            layout.resting
          }
          resting={layout.resting}
          caret={running() ? layout.caret : undefined}
          carried={fxCues.carried}
          carriedFrom={layout.carried}
        />
      </Show>
      <Show when={captioned()}>
        <CaptionBar
          ref={setCaption}
          side={layout.captionSide}
          inset={layout.captionInset}
          steps={chapterScenes()}
          current={currentInChapter()}
          progress={progress()}
          text={stage.bubble}
          note={stage.waiting || stage.note}
          recap={fxCues.recaps[fxCues.recaps.length - 1]}
          summary={openedSummary()}
          narrated={narrated() && !live()}
        >
          <KeysView cue={fxCues.keys} side={layout.captionSide} />
        </CaptionBar>
      </Show>
      <ChapterCardView
        card={fxCues.card}
        speed={run()?.speed ?? 1}
        held={!running()}
      />
    </div>
  );
}

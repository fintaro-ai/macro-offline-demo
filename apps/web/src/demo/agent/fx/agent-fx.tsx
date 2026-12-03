// The live agent's effects: everything that makes its work easy to follow
// beyond the cursor and the bubble. Mounted once inside the agent's layer
// (`ui/agent-layer.tsx`), below the controls and the cursor. It only reads
// the agent's state and the cues scripts raise; it performs nothing.
import {
  createEffect,
  createMemo,
  createSignal,
  on,
  Show,
  untrack,
} from 'solid-js';
import { useLiveAgent } from '../ui/context';
import { CaptionBar, type RunSummary } from './caption-bar';
import { ChapterCardView } from './chapter-card';
import { fxCues, resetCues } from './cues';
import { CursorFx } from './cursor-fx';
import { cutoutBox, fillsWindow, labelPlacement } from './geometry';
import { Gain, ResultPulse, Spotlight } from './spotlight';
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

  const [root, setRoot] = createSignal<HTMLElement>();
  const [caption, setCaption] = createSignal<HTMLElement>();
  const [label, setLabel] = createSignal<HTMLElement>();

  // When the cursor last moved, and how often it had pressed when this run
  // began: read by the frame loop and the summary, never rendered directly.
  let movedAt = performance.now();
  let pressesBefore = 0;

  createEffect(
    on(
      () => [stage.x, stage.y],
      () => {
        movedAt = performance.now();
      },
      { defer: true }
    )
  );

  // A new run starts with no card, recap or highlight left from the last.
  createEffect(
    on(
      () => agent.state.scenes,
      () => {
        resetCues();
        pressesBefore = untrack(() => stage.presses);
      },
      { defer: true }
    )
  );

  const layout = createFxTracking({
    active: () => stage.visible || live(),
    layer: () => root()?.parentElement ?? undefined,
    caption,
    label,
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
  const cutout = createMemo(() => {
    if (!spotlit() || !layout.focus) return undefined;
    return cutoutBox(layout.focus, layout.viewport);
  });
  const dim = () =>
    layout.focus !== undefined && !fillsWindow(layout.focus, layout.viewport);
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

  const summary = createMemo<RunSummary | undefined>(() => {
    const finished = run();
    if (finished?.status !== 'done' || agent.state.mode === 'command') {
      return undefined;
    }

    const said = fxCues.recaps.map((entry) => entry.text);
    const titles = agent.state.scenes.map((entry) => entry.title);
    const elapsed = finished.outcomes.reduce((sum, step) => sum + step.ms, 0);
    return {
      lines: said.length > 0 ? said : titles,
      steps: titles.length,
      clicks: stage.presses - pressesBefore,
      seconds: Math.round(elapsed / 1000),
    };
  });
  // A tour or chapter is narrated in the caption bar; a request the agent
  // carries out keeps its short answers in the bubble beside the cursor.
  const narrated = () => agent.state.mode !== 'command';
  const captioned = () => (live() || summary() !== undefined) && !fxCues.card;
  const bubbleHidden = () => captioned() && narrated();

  return (
    <div
      ref={setRoot}
      data-demo-fx
      data-captioned={bubbleHidden() ? '' : undefined}
      data-card={fxCues.card ? '' : undefined}
      aria-hidden="true"
    >
      <Spotlight
        cutout={cutout()}
        dim={dim()}
        targetId={layout.focusId}
        verb={verb()}
        label={labelPlace()}
        labelRef={setLabel}
      />
      <ResultPulse id={fxCues.result?.id} box={layout.result} />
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
          caret={layout.caret}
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
          note={stage.note}
          recap={fxCues.recaps[fxCues.recaps.length - 1]}
          summary={summary()}
          narrated={narrated()}
        />
      </Show>
      <ChapterCardView
        card={fxCues.card}
        speed={run()?.speed ?? 1}
        held={!running()}
      />
    </div>
  );
}

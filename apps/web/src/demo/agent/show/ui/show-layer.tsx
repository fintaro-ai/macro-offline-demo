// Everything a show draws around the running app: the acts' cards, the strip
// above, the figure and what it says. It also moves the app itself
// (`../stage.ts`) as the steps say, and gives the page back when the run
// ends, however it ends.
import { interfaceLanguage, t } from '@app/lib/i18n';
import { Telemetry } from '@macro-inc/observability';
import { createEffect, on, onCleanup, onMount, Show } from 'solid-js';
import { isAgentKey } from '../../../agent-keys';
import { detach } from '../../../runtime/timing';
import { spokenLanguageFor } from '../../call/agent-call';
import { usePersona } from '../../persona/context';
import { nextFrame, prefersReducedMotion } from '../../runtime/stage';
import { useLiveAgent } from '../../ui/context';
import { useExplainVoice } from '../../ui/explain-voice';
import { easeInOut } from '../core/transitions';
import { FULL_POSE, mixPose } from '../core/world-pose';
import { boardState } from '../practice/overview';
import { loadRecordedVoice, type RecordedVoice } from '../recorded-voice';
import { exposeRecordingApi, RECORDING } from '../recording';
import { applyWorld, raiseStage, setBackdrop } from '../stage';
import {
  closeStage,
  finishLine,
  leaveStage,
  placeWorld,
  type ShowLine,
  setVoiced,
  setVoiceTracks,
  showState,
} from '../state';
import { ActCardView } from './act-card';
import { Board } from './board';
import { Coach, coachText } from './coach';
import { ShowFigure } from './figure';
import { ShowBar } from './show-bar';
import { SpeechBubble } from './speech-bubble';
import './show.css';

/** The app fills the window again in this time once the show is over. */
const LEAVE_MS = 640;

function Stage() {
  const agent = useLiveAgent();
  const voice = useExplainVoice();
  const persona = usePersona();
  const status = () => agent.state.run?.status;
  const playing = () =>
    status() === 'running' || status() === 'paused' || status() === 'takeover';

  onMount(() => onCleanup(raiseStage()));
  createEffect(on(() => showState.world, applyWorld));
  // While the page is the visitor's, it looks and answers as it always does.
  const theirs = () =>
    showState.yours !== undefined && showState.card === undefined;
  createEffect(on(theirs, (yes) => setBackdrop(!yes)));

  const choosing = () => boardState.cases.length > 0;
  // Behind a card or the overview's tiles nothing of the agent's work shows.
  const covered = () => showState.card !== undefined || choosing();

  // Out of sight, the page is out of the visitor's reach as well. While an
  // act's card is on, the agent opens the next screen there and needs it.
  const shut = () =>
    showState.world.opacity === 0 &&
    (showState.overview || status() !== 'running');
  createEffect(() => document.body.toggleAttribute('inert', shut()));
  onCleanup(() => document.body.removeAttribute('inert'));

  // The focus goes with the card it was on, or stays behind on the page: the
  // next Tab then begins with what is on screen.
  let layer!: HTMLElement;
  createEffect(
    on([() => showState.act?.id, choosing, theirs], () => {
      const at = document.activeElement;
      const lost = !at || at === document.body || at.closest('[inert]');
      if (lost) layer.focus({ preventScroll: true });
    })
  );
  // A screen reader says only what comes into a region already there.
  const asked = () => {
    if (theirs()) return coachText();
    return choosing() ? showState.line?.text : undefined;
  };

  // One span per show on screen, from its first act to the page's return.
  const span = Telemetry.span('demo.show');
  onCleanup(() => span.end());

  // To its end whatever runs next, which may be a show itself: it waits
  // (`untilFree`) and finds a stage of its own.
  const giveBack = async () => {
    span.setAttr('show.act', showState.act?.id ?? 'none');
    span.setAttr('show.outcome', status() ?? 'none');
    leaveStage();
    const from = { ...showState.world };
    const since = performance.now();
    let p = prefersReducedMotion() ? 1 : 0;
    while (p < 1) {
      await nextFrame();
      p = Math.min((performance.now() - since) / LEAVE_MS, 1);
      placeWorld(mixPose(from, FULL_POSE, easeInOut(p)));
    }
    closeStage();
  };
  createEffect(
    on(playing, (now, before) => {
      if (!before || now || showState.leaving) return;
      detach(giveBack(), 'the end of the show');
    })
  );

  // A hidden tab gets no frames and nobody watches it: the show waits there
  // for the visitor, instead of running out of time.
  let held = false;
  const followTab = () => {
    if (document.hidden && status() === 'running' && !showState.leaving) {
      held = true;
      agent.pause();
    } else if (!document.hidden && held) {
      held = false;
      if (status() === 'paused') agent.resume();
    }
  };
  onMount(() => {
    followTab();
    document.addEventListener('visibilitychange', followTab);
    onCleanup(() =>
      document.removeEventListener('visibilitychange', followTab)
    );
  });

  // The show's recorded voice, else a voice on this device. The page may
  // sound only once the visitor pressed something on it. A sound that came
  // with the show ends with it.
  const wasSilent = !voice.audible();
  let recorded: RecordedVoice | undefined;
  let gone = false;
  const loadVoice = async () => {
    const own = await loadRecordedVoice(showState.voice);
    if (gone || !own) return;
    recorded = own;
    setVoiceTracks(own.tracks);
    const maySound = navigator.userActivation?.hasBeenActive && !voice.muted();
    if (maySound) voice.setAudible(true);
  };
  onMount(() => {
    if (!RECORDING) detach(loadVoice(), 'the show voice');
  });
  onCleanup(() => {
    gone = true;
    if (wasSilent && !voice.inCall()) voice.setAudible(false);
    if (!recorded) return;
    recorded.close();
    setVoiceTracks({});
  });

  /** Says the line from where it is; true once it was heard to its end. */
  const sayAloud = async ({ id, text }: ShowLine) => {
    if (recorded?.has(id, text)) return recorded.play(id, showState.saidMs);
    // A voice of the browser cannot take a line up in its middle.
    if (showState.saidMs > 0) return false;
    return voice.narration.speak(text, spokenLanguageFor(interfaceLanguage()));
  };

  // A line said aloud lasts as long as the voice needs, and a held show is
  // silent.
  let turn = 0;
  createEffect(
    on(
      [
        () => showState.line?.id,
        voice.audible,
        // The run after the show has nothing to do with its lines.
        () => status() === 'running' && !showState.leaving,
      ],
      ([id, audible, playsOn]) => {
        turn += 1;
        recorded?.stop();
        // Who goes on early takes the line away while it is still being said.
        if (!playsOn || !id) voice.narration.cancel();
        const { line } = showState;
        if (!id || !line || !audible || !playsOn) {
          setVoiced(false);
          return;
        }
        const mine = turn;
        const speak = async () => {
          setVoiced(true);
          const heard = await sayAloud(line);
          if (mine !== turn) return;
          setVoiced(false);
          if (heard) finishLine();
        };
        detach(speak(), 'the show line');
      }
    )
  );

  // Escape leaves the overview wherever the focus is: a press beside the tiles
  // takes it off the layer. The page behind is out of reach and does not get
  // the key. Beside the visitor's own work, Escape stays the app's key.
  const leaveOverview = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || isAgentKey(event)) return;
    // The agent's panel, if it is open, closes first.
    if (agent.state.panelOpen) return;
    event.stopPropagation();
    if (!event.repeat) detach(agent.stop(), 'the tutorial stop');
  };
  createEffect(
    on(choosing, (yes) => {
      if (!yes) return;
      window.addEventListener('keydown', leaveOverview, true);
      onCleanup(() =>
        window.removeEventListener('keydown', leaveOverview, true)
      );
    })
  );

  return (
    <section
      ref={layer}
      tabindex="-1"
      data-demo-show-layer
      data-card={covered() ? '' : undefined}
      aria-label={t('demo.showLabel', { name: persona().name })}
      class="demo-show-layer"
      classList={{ 'demo-show-leaving': showState.leaving }}
    >
      <p class="sr-only" role="status">
        {asked()}
      </p>
      <ActCardView />
      <Board />
      <Show when={!theirs()} fallback={<Coach />}>
        <ShowBar />
        <Show when={!choosing()}>
          <SpeechBubble />
        </Show>
      </Show>
      <ShowFigure />
    </section>
  );
}

export function ShowLayer() {
  onMount(() => onCleanup(exposeRecordingApi()));
  return (
    <Show when={showState.on}>
      <Stage />
    </Show>
  );
}

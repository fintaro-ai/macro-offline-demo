/**
 * What the agent's call window (`explain-window.tsx`) shows, kept beside the
 * agent rather than in the window: the transcript (the agent's lines and the
 * visitor's requests), how far the newest line has been said, what is open,
 * the corner and when the call began. The window mounts only while a run is
 * on and the panel is closed, so it reads all of this from here: a request
 * sent from the panel, opening the panel and closing it again, or a new run
 * lose nothing the window showed.
 */
import { interfaceLanguage } from '@app/lib/i18n';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { isMobileWidth } from '@core/mobile/mobileWidth';
import {
  type Accessor,
  createContext,
  createEffect,
  createSignal,
  on,
  onCleanup,
  useContext,
} from 'solid-js';
import { detach } from '../../runtime/timing';
import { spokenLanguageFor } from '../call/agent-call';
import type { LiveAgent } from '../runtime/agent';
import { prefersReducedMotion } from '../runtime/stage';
import type { ExplainVoice } from './explain-voice';
import {
  appendLine,
  type Corner,
  type ExplainWindowAction,
  type ExplainWindowView,
  initialView,
  reduceView,
  spokenPart,
  type TranscriptLine,
} from './explain-window-model';

/** How often the word-by-word transcript moves on. */
const WORD_TICK_MS = 60;

export type ExplainSession = {
  lines: Accessor<readonly TranscriptLine[]>;
  /** The newest line the agent said, the one said word by word. */
  lastAgentLine: Accessor<TranscriptLine | undefined>;
  /** What of `line` has been said: all of it unless it is the newest. */
  spoken: (line: TranscriptLine) => string;
  view: Accessor<ExplainWindowView>;
  toggle: (action: ExplainWindowAction) => void;
  corner: Accessor<Corner>;
  setCorner: (corner: Corner) => void;
  /** When the run on screen began, for the window's call timer. */
  startedAt: Accessor<string>;
};

type RunStatus = NonNullable<LiveAgent['state']['run']>['status'];

function isActive(status: RunStatus | undefined): boolean {
  return status === 'running' || status === 'paused' || status === 'takeover';
}

export function createExplainSession(
  agent: LiveAgent,
  voice: ExplainVoice
): ExplainSession {
  const stage = agent.stage.state;
  const status = () => agent.state.run?.status;
  const reducedMotion = prefersReducedMotion();

  const [lines, setLines] = createSignal<readonly TranscriptLine[]>([]);
  // How long the newest agent line has been said: it moves on only while
  // the run is running, so Pause and a takeover hold the words where they are.
  const [saidMs, setSaidMs] = createSignal(0);
  const [view, setView] = createSignal(
    initialView(isTouchDevice() && isMobileWidth())
  );
  const [corner, setCorner] = createSignal<Corner>('bottom-right');
  const [startedAt, setStartedAt] = createSignal(new Date().toISOString());

  // What the agent says, as it says it, read aloud when the window's Mute is off.
  createEffect(
    on(
      () => stage.bubble,
      (text) => {
        if (!text) return;
        setLines((current) => appendLine(current, 'agent', text));
        setSaidMs(0);
        if (voice.audible() && !voice.inCall() && !agent.state.panelOpen) {
          detach(
            voice.narration.speak(text, spokenLanguageFor(interfaceLanguage())),
            'the agent window line'
          );
        }
      }
    )
  );

  // What the visitor asked, typed or spoken in the panel, also before the
  // run it starts puts the window on screen.
  let heard = agent.state.transcript.length;
  createEffect(
    on(
      () => agent.state.transcript.length,
      (count) => {
        const fresh = agent.state.transcript.slice(heard, count);
        heard = count;
        for (const entry of fresh) {
          if (entry.from === 'visitor')
            setLines((current) => appendLine(current, 'visitor', entry.text));
        }
      },
      { defer: true }
    )
  );

  // A run coming on screen starts the call's timer; the panel opening and
  // closing over it does not.
  createEffect(
    on(
      () => isActive(status()),
      (active, wasActive) => {
        if (active && !wasActive) setStartedAt(new Date().toISOString());
      }
    )
  );

  const lastAgentLine = () =>
    [...lines()].reverse().find((line) => line.from === 'agent');
  const spoken = (line: TranscriptLine) =>
    line === lastAgentLine()
      ? spokenPart(line.text, saidMs(), agent.state.speed, reducedMotion)
      : line.text;

  // The words move on while the newest line is still being said and the run runs.
  createEffect(
    on([lastAgentLine, () => status() === 'running'], ([line, running]) => {
      if (!line || !running || reducedMotion) return;
      if (spoken(line).length >= line.text.length) return;
      let last = performance.now();
      const timer = setInterval(() => {
        const now = performance.now();
        setSaidMs((said) => said + Math.max(0, now - last));
        last = now;
        if (spoken(line).length >= line.text.length) clearInterval(timer);
      }, WORD_TICK_MS);
      onCleanup(() => clearInterval(timer));
    })
  );

  return {
    lines,
    lastAgentLine,
    spoken,
    view,
    toggle: (action) => setView((current) => reduceView(current, action)),
    corner,
    setCorner,
    startedAt,
  };
}

export const ExplainSessionContext = createContext<ExplainSession>();

export function useExplainSession(): ExplainSession {
  const session = useContext(ExplainSessionContext);
  if (!session) throw new Error('useExplainSession needs the agent above it');
  return session;
}

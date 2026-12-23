/**
 * Whether the agent's lines are read aloud, shared by its call window
 * (`explain-window.tsx`, the Mute button) and a call to the agent
 * (`../call/agent-call.ts`). A tour starts silent; a call turns the voice
 * on, and hanging up turns it off again. Lines are read only by a voice on
 * this device (`../../voice/narration.ts`).
 */
import {
  type Accessor,
  createContext,
  createSignal,
  useContext,
} from 'solid-js';
import { createNarration, type Narration } from '../../voice/narration';

export type ExplainVoice = {
  narration: Narration;
  /** The lines are read aloud. */
  audible: Accessor<boolean>;
  setAudible: (audible: boolean) => void;
  /** The visitor's own switch. */
  toggle: () => void;
  /** They turned the sound off with it: a show does not turn it on again. */
  muted: Accessor<boolean>;
  /** A call to the agent is on: the call reads the lines, not the window. */
  inCall: Accessor<boolean>;
  setInCall: (inCall: boolean) => void;
};

export function createExplainVoice(
  narration: Narration = createNarration()
): ExplainVoice {
  const [audible, setAudibleSignal] = createSignal(false);
  const [muted, setMuted] = createSignal(false);
  const [inCall, setInCallSignal] = createSignal(false);
  const setAudible = (next: boolean) => {
    if (!next) narration.cancel();
    narration.setEnabled(next);
    setAudibleSignal(next);
  };
  return {
    narration,
    audible,
    setAudible,
    toggle: () => {
      setMuted(audible());
      setAudible(!audible());
    },
    muted,
    inCall,
    setInCall: (next) => {
      setInCallSignal(next);
      setAudible(next);
    },
  };
}

export const ExplainVoiceContext = createContext<ExplainVoice>();

export function useExplainVoice(): ExplainVoice {
  const voice = useContext(ExplainVoiceContext);
  if (!voice) throw new Error('useExplainVoice needs the agent above it');
  return voice;
}

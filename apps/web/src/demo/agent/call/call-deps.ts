/**
 * The page's side of an agent call (`agent-call.ts`, `house-ai-call.ts`): the
 * demo store, the app's query cache for the call record, local speech
 * synthesis and the interface language. Kept apart so the call flow is tested
 * with stand-ins.
 */
import { interfaceLanguage, t } from '@app/lib/i18n';
import { callKeys } from '@app/lib/queries/call/keys';
import { queryClient } from '@app/lib/queries/client';
import { getDemoStore } from '../../store/current';
import { createNarration } from '../../voice/narration';
import type { ExplainVoice } from '../ui/explain-voice';
import {
  type AgentCallDeps,
  CALL_CHAPTER_ID,
  spokenLanguageFor,
} from './agent-call';
import type { HouseAiCallDeps } from './house-ai-call';

/**
 * Unlocks speech on the visitor's first tap: some mobile browsers speak
 * only after a gesture, and the agent starts speaking after the call
 * connects, outside the tap on Call. Returns the removal.
 */
function unlockSpeechOnFirstTap(): () => void {
  if (typeof speechSynthesis === 'undefined') return () => undefined;
  const unlock = (event: Event) => {
    if (!event.isTrusted) return;
    window.removeEventListener('pointerdown', unlock, true);
    const silent = new SpeechSynthesisUtterance(' ');
    silent.volume = 0;
    speechSynthesis.speak(silent);
  };
  window.addEventListener('pointerdown', unlock, true);
  return () => window.removeEventListener('pointerdown', unlock, true);
}

/** Shows the call record again after its transcript changed. */
function refreshCallRecord(callId: string): void {
  queryClient.invalidateQueries({
    queryKey: callKeys.record(callId).queryKey,
  });
}

/**
 * The call shares the call window's voice: its Mute silences the call too.
 * `appName` is the brand's product name, which the greeting says.
 */
export function liveAgentCallDeps(
  voice: ExplainVoice,
  appName: () => string
): AgentCallDeps & { dispose: () => void } {
  return {
    store: getDemoStore,
    refreshRecord: refreshCallRecord,
    narration: voice.narration,
    onCall: voice.setInCall,
    audible: voice.audible,
    language: () => spokenLanguageFor(interfaceLanguage()),
    greeting: (name) => t('demo.agentCallGreeting', { name, app: appName() }),
    goodbye: () => t('demo.agentCallGoodbye'),
    chapterId: CALL_CHAPTER_ID,
    dispose: unlockSpeechOnFirstTap(),
  };
}

/**
 * The house AI's call without the live agent: its own voice, since no
 * call window has one. Its greeting names it.
 */
export function houseAiCallDeps(): HouseAiCallDeps & { dispose: () => void } {
  const narration = createNarration();
  return {
    store: getDemoStore,
    refreshRecord: refreshCallRecord,
    narration,
    language: () => spokenLanguageFor(interfaceLanguage()),
    greeting: (name) => t('demo.houseAiCallGreeting', { name }),
    dispose: unlockSpeechOnFirstTap(),
  };
}

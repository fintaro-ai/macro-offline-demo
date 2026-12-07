/**
 * The page's side of an agent call (`agent-call.ts`): the demo store, the
 * app's query cache for the call record, local speech synthesis and the
 * interface language. Kept apart so the call flow is tested with stand-ins.
 */
import { interfaceLanguage, t } from '@app/lib/i18n';
import { callKeys } from '@app/lib/queries/call/keys';
import { queryClient } from '@app/lib/queries/client';
import { getDemoStore } from '../../store/current';
import { createNarration } from '../../voice/narration';
import {
  type AgentCallDeps,
  CALL_CHAPTER_ID,
  spokenLanguageFor,
} from './agent-call';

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

export function liveAgentCallDeps(): AgentCallDeps & { dispose: () => void } {
  return {
    store: getDemoStore,
    refreshRecord: (callId) => {
      queryClient.invalidateQueries({
        queryKey: callKeys.record(callId).queryKey,
      });
    },
    narration: createNarration(),
    language: () => spokenLanguageFor(interfaceLanguage()),
    greeting: (name) => t('demo.agentCallGreeting', { name }),
    goodbye: () => t('demo.agentCallGoodbye'),
    chapterId: CALL_CHAPTER_ID,
    dispose: unlockSpeechOnFirstTap(),
  };
}

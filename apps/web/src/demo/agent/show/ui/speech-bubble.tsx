// What the figure says, beside it at the window's foot. The whole line is
// there at once, so it can be read ahead; the words said so far are strong.
import { interfaceLanguage, t } from '@app/lib/i18n';
import { createMemo, For, Show } from 'solid-js';
import { isDemoLocale } from '../../../store/types';
import { usePersona } from '../../persona/context';
import { prefersReducedMotion } from '../../runtime/stage';
import { useLiveAgent } from '../../ui/context';
import { wordsBegun } from '../core/speech';
import type { Localized } from '../define';
import { type ShowLine, showState } from '../state';

/** The figure says du, also here; the app's own texts say Sie. */
const TAKEN_OVER: Localized = {
  de: 'Du übernimmst. Soll ich weitermachen?',
  en: 'You are taking over. Shall I go on?',
};

function takenOverText(): string {
  const language = interfaceLanguage();
  return isDemoLocale(language)
    ? TAKEN_OVER[language]
    : t('demo.agentTakeover');
}

function Bubble(props: { line: ShowLine }) {
  const persona = usePersona();
  const spoken = createMemo(() => props.line.words.map((word) => word.text));
  const begun = createMemo(() =>
    prefersReducedMotion()
      ? spoken().length
      : wordsBegun(spoken(), showState.saidMs, props.line.ms)
  );

  return (
    <div class="demo-show-bubble" data-spot={showState.spot}>
      <span class="demo-show-speaker">
        {t('demo.fintaroCursorTag', { name: persona().name })}
      </span>
      <p class="demo-show-words">
        <For each={props.line.words}>
          {(word, at) => (
            <>
              <span
                class="demo-show-word"
                data-said={at() < begun() ? '' : undefined}
                data-strong={word.strong ? '' : undefined}
              >
                {word.text}
              </span>{' '}
            </>
          )}
        </For>
      </p>
    </div>
  );
}

export function SpeechBubble() {
  const agent = useLiveAgent();
  const takenOver = () => agent.state.run?.status === 'takeover';
  // One element per line, so each comes in anew.
  const lines = () => (showState.line ? [showState.line] : []);

  return (
    <div class="demo-show-speech" role="status">
      <Show
        when={!takenOver()}
        fallback={
          <div class="demo-show-bubble" data-spot={showState.spot}>
            <p class="demo-show-words">{takenOverText()}</p>
          </div>
        }
      >
        <For each={lines()}>{(line) => <Bubble line={line} />}</For>
      </Show>
    </div>
  );
}

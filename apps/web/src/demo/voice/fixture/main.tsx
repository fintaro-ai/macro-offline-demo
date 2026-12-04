/**
 * A page with nothing but the local speech input: the microphone button, the
 * language and model choices, and a log of what the engine reported. The
 * end-to-end test (`e2e/voice-e2e.ts`) drives it; open it by hand at
 * `/src/demo/voice/fixture/index.html` on a demo dev server.
 *
 * Query: `?ui=de|en` interface language, `?language=auto|de|en`,
 * `?model=fast|accurate`, `?device=auto|wasm|webgpu`.
 */
import '@app/index.css';
import { setInterfaceLanguage, t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { ToggleSwitch } from '@ui';
import { createSignal, For, Show } from 'solid-js';
import { render } from 'solid-js/web';
import type {
  VoiceFinal,
  VoiceLanguage,
  VoiceModelChoice,
} from '../core/types';
import { createVoiceInputState } from '../create-voice-input';
import type { DevicePreference } from '../engine/protocol';
import { createNarration } from '../narration';
import { VoiceButton } from '../voice-button';

type LoggedEvent = { at: number; type: string; detail: unknown };

declare global {
  interface Window {
    __MACRO_DEMO_VOICE_FIXTURE__?: {
      events: LoggedEvent[];
      state(): string;
      error(): unknown;
      engine(): unknown;
      finals(): readonly VoiceFinal[];
      load(): Promise<boolean>;
    };
  }
}

const params = new URLSearchParams(window.location.search);
const pick = <T extends string>(
  name: string,
  allowed: readonly T[],
  fallback: T
) => {
  const value = params.get(name);
  return allowed.find((entry) => entry === value) ?? fallback;
};

setInterfaceLanguage(pick('ui', ['de', 'en'] as const, 'de'));

function Fixture() {
  const [language, setLanguage] = createSignal<VoiceLanguage>(
    pick('language', ['auto', 'de', 'en'] as const, 'auto')
  );
  const [model, setModel] = createSignal<VoiceModelChoice>(
    pick('model', ['fast', 'accurate'] as const, 'fast')
  );
  const device = pick<DevicePreference>(
    'device',
    ['auto', 'wasm', 'webgpu'],
    'auto'
  );
  const events: LoggedEvent[] = [];
  const log = (type: string, detail: unknown) =>
    events.push({ at: Math.round(performance.now()), type, detail });

  const narration = createNarration();
  const [narrating, setNarrating] = createSignal(false);

  const voice = createVoiceInputState({
    options: () => ({ language: language(), model: model() }),
    dependencies: { device },
    onPartial: (partial) => log('partial', partial),
    onPass: (pass) => log('pass', pass),
    onFinal: (final) => {
      log('final', final);
      // Stands in for the Live-Agent's answer: reads the text back.
      if (narrating()) {
        fireAndForget(
          narration.speak(final.text, final.language),
          'demo-voice'
        );
      }
    },
  });

  window.__MACRO_DEMO_VOICE_FIXTURE__ = {
    events,
    state: voice.state,
    error: voice.error,
    engine: voice.engine,
    finals: voice.finals,
    load: voice.load,
  };

  return (
    <main class="mx-auto flex max-w-2xl flex-col gap-6 p-6 text-ink">
      <h1 class="text-lg font-medium">{t('demo.voiceStart')}</h1>

      <div class="flex flex-wrap items-center gap-4 text-sm">
        <label class="flex items-center gap-2">
          {t('demo.voiceLanguage')}
          <select
            data-testid="voice-language"
            class="rounded-md border border-edge bg-surface px-2 py-1"
            value={language()}
            onChange={(event) =>
              setLanguage(event.currentTarget.value as VoiceLanguage)
            }
          >
            <option value="auto">{t('demo.voiceLanguageAuto')}</option>
            <option value="de">{t('demo.voiceLanguageGerman')}</option>
            <option value="en">{t('demo.voiceLanguageEnglish')}</option>
          </select>
        </label>
        <label class="flex items-center gap-2">
          {t('demo.voiceModel')}
          <select
            data-testid="voice-model"
            class="rounded-md border border-edge bg-surface px-2 py-1"
            value={model()}
            disabled={
              voice.state() === 'listening' || voice.state() === 'loading'
            }
            onChange={(event) =>
              setModel(event.currentTarget.value as VoiceModelChoice)
            }
          >
            <option value="fast">{t('demo.voiceModelFast')}</option>
            <option value="accurate">{t('demo.voiceModelAccurate')}</option>
          </select>
        </label>
        <Show when={narration.supported()}>
          <ToggleSwitch
            checked={narrating()}
            label={t('demo.voiceNarration')}
            onChange={(next: boolean) => {
              setNarrating(next);
              narration.setEnabled(next);
            }}
          />
        </Show>
      </div>

      <VoiceButton voice={voice} />

      <Show when={voice.engine()}>
        {(engine) => (
          <p data-testid="voice-engine" class="text-xs text-ink-muted">
            {engine().model} · {engine().device} · {engine().threads} thread(s)
            · VAD {engine().vad} · {engine().loadMs} ms
          </p>
        )}
      </Show>

      <ol class="flex flex-col gap-1 text-xs text-ink-muted">
        <For each={voice.finals()}>
          {(final) => (
            <li data-testid="voice-final-row">
              [{final.language}] {final.text} ({final.audioMs} ms, +
              {final.latencyMs} ms)
            </li>
          )}
        </For>
      </ol>
    </main>
  );
}

const root = document.getElementById('root');
if (root) render(() => <Fixture />, root);

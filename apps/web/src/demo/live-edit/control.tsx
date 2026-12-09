// "Live editing" in the demo controls: the scenes where agents write into real
// files while the visitor watches, each with Start and Stop. Shown with the
// demo's tools, or on a page opened with `?demo-live` (`request.ts`).
import { SettingsRow } from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { Button, Tabs } from '@ui';
import { createSignal, For, Show, useContext } from 'solid-js';
import { DEMO_TOOLS } from '../tools';
import { DemoShellContext } from '../ui/context';
import { liveEditState, startLiveScene, stopLiveScene } from './live';
import { type LiveSceneCard, liveSceneCards } from './registry';
import { liveEditLinked } from './request';
import { isActiveStatus } from './session';

function agentChoices(card: LiveSceneCard): number[] {
  const choices: number[] = [];
  for (let count = card.minAgents; count <= card.agentCount; count += 1) {
    choices.push(count);
  }
  return choices;
}

function SceneRow(props: { card: LiveSceneCard }) {
  // The scene plays on the page behind the controls: they step aside.
  const shell = useContext(DemoShellContext);
  const [agents, setAgents] = createSignal<number>();
  const count = () => agents() ?? props.card.agentCount;
  const playing = () => {
    const state = liveEditState();
    return state.sceneId === props.card.id && isActiveStatus(state.status);
  };
  const choices = () => agentChoices(props.card);
  return (
    <SettingsRow
      class="min-h-0 gap-3 px-0 py-1.5"
      label={
        <span class="text-[13px]" data-demo-live-scene-title>
          {t(props.card.titleKey)}
        </span>
      }
      description={
        <span class="flex flex-col gap-0.5 text-xs">
          <span>{t(props.card.descriptionKey)}</span>
          <Show when={props.card.agentCount > 1}>
            <span data-demo-live-scene-mode class="text-ink-muted">
              {t('demoLiveEdit.agentCount', { count: count() })}
              {' · '}
              {props.card.parallel
                ? t('demoLiveEdit.modeParallel')
                : t('demoLiveEdit.modeSequence')}
            </span>
          </Show>
        </span>
      }
    >
      <div class="flex flex-wrap items-center justify-end gap-2">
        <Show when={choices().length > 1 && !playing()}>
          <Tabs
            aria-label={t('demoLiveEdit.agentsLabel')}
            options={choices().map((choice) => ({
              value: String(choice),
              label: String(choice),
            }))}
            value={String(count())}
            onChange={(value) => setAgents(Number(value))}
            size="sm"
          />
        </Show>
        <Show
          when={playing()}
          fallback={
            <Button
              variant="secondary"
              size="sm"
              data-demo-live-start={props.card.id}
              onClick={() => {
                shell?.closePanel();
                fireAndForget(
                  startLiveScene(props.card.id, { agents: count() }),
                  'demo.live_edit.start'
                );
              }}
            >
              {t('demoLiveEdit.start')}
            </Button>
          }
        >
          <Button
            variant="secondary"
            size="sm"
            data-demo-live-stop-scene={props.card.id}
            onClick={() => stopLiveScene()}
          >
            {t('demoLiveEdit.stop')}
          </Button>
        </Show>
      </div>
    </SettingsRow>
  );
}

export function LiveEditSection() {
  const cards = () => liveSceneCards();
  return (
    <Show when={DEMO_TOOLS || liveEditLinked()}>
      <section
        data-demo-live-edit-section
        aria-labelledby="demo-live-edit-title"
        class="flex flex-col gap-1"
      >
        <h3 id="demo-live-edit-title" class="text-[13px] font-medium text-ink">
          {t('demoLiveEdit.title')}
        </h3>
        <p class="text-xs text-ink-muted">{t('demoLiveEdit.hint')}</p>
        <Show
          when={cards().length > 0}
          fallback={
            <p class="text-xs text-ink-muted">{t('demoLiveEdit.noScenes')}</p>
          }
        >
          <For each={cards()}>{(card) => <SceneRow card={card} />}</For>
        </Show>
      </section>
    </Show>
  );
}

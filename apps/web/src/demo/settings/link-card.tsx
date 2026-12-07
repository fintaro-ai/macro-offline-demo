// "Link for the next visitor": the part of "Tailor the demo" that puts
// everything a visitor should land in into one link: the parts (the choice
// above), the brand, how the demo starts, the language, the page and the live
// agent's tour or chapter and its speed. Built by `demoLink` (./link.ts).
import { SettingsRow } from '@app/features/settings/primitives';
import { interfaceLanguage, t } from '@app/lib/i18n';
import { isLanguage, nativeLanguageName } from '@app/lib/i18n/languages';
import { toast } from '@core/component/Toast/Toast';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { fireAndForget } from '@core/util/fireAndForget';
import CaretDownIcon from '@icon/system/regular/caret-down.svg';
import LinkIcon from '@icon/system/regular/link.svg';
import { Button, cn, Select, ToggleSwitch } from '@ui';
import {
  createMemo,
  createResource,
  createSignal,
  type JSX,
  Show,
} from 'solid-js';
import { AGENT_SPEED_STEPS, type AgentSpeedId } from '../agent/runtime/speed';
import type { DemoStartFlow } from '../store/meta';
import { ORIGINAL_KIT_ID } from '../studio/engine/original';
import { useBrandStudio } from '../studio/engine/store';
import { demoLink } from './link';
import { demoChoice } from './state';

type Option = { id: string; label: string };

const KEEP = 'keep';
const NO_AGENT = 'none';
const WHOLE_TOUR = 'tour';

const START_LABELS = {
  [KEEP]: 'demoSettings.linkStartKeep',
  onboarding: 'demoSettings.linkStartOnboarding',
  'signed-in': 'demoSettings.linkStartSignedIn',
  'signed-out': 'demoSettings.linkStartSignedOut',
} as const;

type StartId = keyof typeof START_LABELS;

function isStartFlow(id: StartId): id is DemoStartFlow {
  return id !== KEEP;
}

/** The chapters the agent can play here, loaded with the agent's scripts. */
async function loadChapters(): Promise<Option[]> {
  const { chaptersFor } = await import('../agent/scripts');
  return chaptersFor(isTouchDevice()).map((chapter) => ({
    id: chapter.id,
    label: t(chapter.titleKey),
  }));
}

function currentRoute(): string {
  return location.hash.replace(/^#/, '') || '/';
}

function OptionSelect(props: {
  label: string;
  data: string;
  options: Option[];
  value: string;
  onChange: (id: string) => void;
}) {
  const selected = () =>
    props.options.find((option) => option.id === props.value) ??
    props.options[0];
  return (
    <Select<Option>
      class="w-40 min-w-0 shrink-0"
      options={props.options}
      optionValue="id"
      optionTextValue="label"
      value={selected()}
      onChange={(option) => option && props.onChange(option.id)}
      disallowEmptySelection
      itemComponent={(itemProps) => (
        <Select.Item item={itemProps.item}>
          <Select.ItemLabel class="truncate">
            {itemProps.item.rawValue.label}
          </Select.ItemLabel>
          <Select.ItemIndicator />
        </Select.Item>
      )}
    >
      <Select.Trigger
        aria-label={props.label}
        data-demo-link={props.data}
        data-demo-link-value={props.value}
        class="w-full"
      >
        <Select.Value<Option>>
          {(state) => (
            <span class="truncate">{state.selectedOption().label}</span>
          )}
        </Select.Value>
        <Select.Icon />
      </Select.Trigger>
      <Select.Content class="max-w-[calc(100vw-1rem)]" portalScope="local">
        <Select.Listbox />
      </Select.Content>
    </Select>
  );
}

function Row(props: {
  label: string;
  description?: string;
  children: JSX.Element;
}) {
  return (
    <SettingsRow
      class="min-h-0 gap-3 px-0 py-1.5"
      label={<span class="text-[13px]">{props.label}</span>}
      description={
        props.description ? (
          <span class="text-xs">{props.description}</span>
        ) : undefined
      }
    >
      {props.children}
    </SettingsRow>
  );
}

export function DemoLinkCard() {
  const studio = useBrandStudio();
  const kit = () => studio.activeKit();
  const branded = () => kit().id !== ORIGINAL_KIT_ID;

  const [expanded, setExpanded] = createSignal(false);
  const [start, setStart] = createSignal<StartId>(KEEP);
  const [withBrand, setWithBrand] = createSignal(true);
  const [withLanguage, setWithLanguage] = createSignal(false);
  const [withPage, setWithPage] = createSignal(false);
  const [agent, setAgent] = createSignal(NO_AGENT);
  const [agentSpeed, setAgentSpeed] = createSignal<AgentSpeedId>('normal');
  const [chapters] = createResource(loadChapters, { initialValue: [] });

  const language = () => interfaceLanguage();
  const languageName = () => {
    const code = language();
    return isLanguage(code) ? nativeLanguageName(code) : code;
  };

  const startOptions = createMemo<Option[]>(() =>
    (Object.keys(START_LABELS) as StartId[]).map((id) => ({
      id,
      label: t(START_LABELS[id]),
    }))
  );
  const agentOptions = createMemo<Option[]>(() => [
    { id: NO_AGENT, label: t('demoSettings.linkAgentNone') },
    { id: WHOLE_TOUR, label: t('demoSettings.linkAgentTour') },
    ...chapters(),
  ]);
  const speedOptions = createMemo<Option[]>(() =>
    AGENT_SPEED_STEPS.map((step) => ({ id: step.id, label: t(step.labelKey) }))
  );

  const link = () => {
    const startId = start();
    return demoLink(location.href, demoChoice(), {
      brand: withBrand() ? (branded() ? kit().id : 'macro') : undefined,
      start: isStartFlow(startId) ? startId : undefined,
      language: withLanguage() ? language() : undefined,
      tour: agent() === NO_AGENT ? undefined : agent(),
      tourSpeed: agentSpeed(),
      route: withPage() ? currentRoute() : undefined,
    });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link());
      toast.success(t('demoSettings.linkCopied'));
    } catch {
      toast.failure(t('demoSettings.linkCopyFailed'));
    }
  };

  return (
    <section
      data-demo-link-card
      aria-labelledby="demo-link-title"
      class="flex flex-col gap-1"
    >
      <div class="flex items-center justify-between gap-2">
        <Button
          variant="ghost"
          size="xs"
          class="min-w-0"
          data-demo-link-toggle
          aria-expanded={expanded()}
          aria-controls="demo-link-options"
          onClick={() => setExpanded((open) => !open)}
        >
          <CaretDownIcon
            class={cn(
              'size-3.5 shrink-0 -rotate-90 transition-transform',
              expanded() && 'rotate-0'
            )}
          />
          <span id="demo-link-title" class="truncate">
            {t('demoSettings.linkTitle')}
          </span>
        </Button>
        <Button
          variant="secondary"
          size="xs"
          class="shrink-0"
          data-demo-settings-copy
          tooltip={{ content: t('demoSettings.copyLinkHint') }}
          onClick={() => fireAndForget(copy(), 'demo-settings-link')}
        >
          <LinkIcon class="size-3.5 shrink-0" />
          {t('demoSettings.copyLink')}
        </Button>
      </div>

      <Show when={expanded()}>
        <div id="demo-link-options" class="flex flex-col">
          <p class="text-xs text-ink-muted">{t('demoSettings.linkSubtitle')}</p>
          <Row label={t('demoSettings.linkStart')}>
            <OptionSelect
              label={t('demoSettings.linkStart')}
              data="start"
              options={startOptions()}
              value={start()}
              onChange={(id) => setStart(id as StartId)}
            />
          </Row>
          <Row
            label={t('demoSettings.linkBrand')}
            description={
              branded()
                ? t('demoSettings.linkBrandHint', { name: kit().name })
                : t('demoSettings.linkBrandOriginal')
            }
          >
            <ToggleSwitch
              size="sm"
              aria-label={t('demoSettings.linkBrand')}
              data-demo-link="brand"
              checked={withBrand()}
              onChange={setWithBrand}
            />
          </Row>
          <Row
            label={t('demoSettings.linkLanguage')}
            description={t('demoSettings.linkLanguageHint', {
              language: languageName(),
            })}
          >
            <ToggleSwitch
              size="sm"
              aria-label={t('demoSettings.linkLanguage')}
              data-demo-link="language"
              checked={withLanguage()}
              onChange={setWithLanguage}
            />
          </Row>
          <Row
            label={t('demoSettings.linkPage')}
            description={t('demoSettings.linkPageHint')}
          >
            <ToggleSwitch
              size="sm"
              aria-label={t('demoSettings.linkPage')}
              data-demo-link="page"
              checked={withPage()}
              onChange={setWithPage}
            />
          </Row>
          <Row label={t('demoSettings.linkAgent')}>
            <OptionSelect
              label={t('demoSettings.linkAgent')}
              data="agent"
              options={agentOptions()}
              value={agent()}
              onChange={setAgent}
            />
          </Row>
          <Show when={agent() !== NO_AGENT}>
            <Row label={t('demoSettings.linkAgentSpeed')}>
              <OptionSelect
                label={t('demoSettings.linkAgentSpeed')}
                data="agent-speed"
                options={speedOptions()}
                value={agentSpeed()}
                onChange={(id) => {
                  const step = AGENT_SPEED_STEPS.find(
                    (entry) => entry.id === id
                  );
                  if (step) setAgentSpeed(step.id);
                }}
              />
            </Row>
            <p class="text-xs text-ink-muted">
              {t('demoSettings.linkAgentTools')}
            </p>
          </Show>
          <code
            data-demo-link-preview
            class="mt-1 block max-h-16 overflow-y-auto break-all rounded-md bg-ink/4 px-2 py-1 text-[11px] text-ink-muted"
          >
            {link()}
          </code>
        </div>
      </Show>
    </section>
  );
}

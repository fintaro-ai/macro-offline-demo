// "Link for the next visitor": the part of "Tailor the demo" that puts
// everything a visitor should land in into one link: the parts (the choice
// above), the brand, how the demo starts, the language, the colour mode, the
// focus mode (`../focus/`), the presenter's logo variant with a kit, the
// interface (Macro or a UI kit variant such as Warmthunder, `../variants/`),
// the page and the live agent's tour or chapter and its speed, or one of the
// ready-made links (`DEMO_LINK_PRESETS`). Built by `demoLink` (./link.ts);
// the link starts all of it on load, with no click. „Aktuelle Ansicht
// teilen“ copies the page's own address instead (`currentViewLink`), which
// already carries every setting and the open view.
import { SettingsRow } from '@app/features/settings/primitives';
import { interfaceLanguage, t } from '@app/lib/i18n';
import { isLanguage, nativeLanguageName } from '@app/lib/i18n/languages';
import { toast } from '@core/component/Toast/Toast';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { fireAndForget } from '@core/util/fireAndForget';
import CaretDownIcon from '@icon/system/regular/caret-down.svg';
import LinkIcon from '@icon/system/regular/link.svg';
import { Button, cn, Input, Select, ToggleSwitch } from '@ui';
import {
  createMemo,
  createResource,
  createSignal,
  type JSX,
  Show,
} from 'solid-js';
import { unwrap } from 'solid-js/store';
import { AGENT_SPEED_STEPS, type AgentSpeedId } from '../agent/runtime/speed';
import { FOCUS_MODE_LABELS } from '../focus/control';
import { DEMO_FOCUS_MODES, isDemoFocusMode } from '../focus/mode';
import { demoFocusMode } from '../focus/state';
import { DEMO_PAGES } from '../mode';
import type { DemoStartFlow } from '../store/meta';
import { demoLogoVariant } from '../studio/engine/logo-variant';
import { ORIGINAL_KIT_ID } from '../studio/engine/original';
import { useBrandStudio } from '../studio/engine/store';
import type { DemoThemeRequest } from '../studio/engine/theme-request';
import { compactKit, isBundledPreset } from '../url-state/carry';
import { flushUrlState } from '../url-state/notify';
import { VARIANTS } from '../variants/registry';
import { WORKSPACE_SHELL_NAME_MAX_LENGTH } from '../workspace-theme/state';
import { demoKitOffered } from './access';
import {
  currentViewLink,
  DEMO_LINK_PRESETS,
  demoLink,
  packedLink,
  presenterLogo,
  presetLink,
} from './link';
import { demoChoice } from './state';

type Option = { id: string; label: string };

/**
 * Who the link is for: the team (demo tools on, the default), everyone, or
 * the page as it is now (`view`, its own address without the tools).
 */
type Audience = 'team' | 'everyone' | 'view';

const COPIED = {
  team: 'demoSettings.linkCopiedTeam',
  everyone: 'demoSettings.linkCopiedEveryone',
  view: 'demoSettings.linkCopiedView',
} as const;

const KEEP = 'keep';
const NO_AGENT = 'none';
const WHOLE_TOUR = 'tour';
const OWN_CHOICE = 'own';
/** The interface option for Macro's own (no `?demo-ui`). */
const MACRO_UI = 'macro';

/** What the link says about desktop tabs: nothing, on, or off again. */
const TABS_LABELS = {
  [KEEP]: 'demoDesktopTabs.linkKeep',
  on: 'demoDesktopTabs.linkOn',
  off: 'demoDesktopTabs.linkOff',
} as const;

type TabsId = keyof typeof TABS_LABELS;

/** The link's `desktopTabs` option for a choice; none for `keep`. */
function desktopTabsOf(id: TabsId): boolean | undefined {
  if (id === KEEP) return undefined;
  return id === 'on';
}

/** What the link says about the workspace theme: nothing, on, or off again. */
const SHELL_LABELS = {
  [KEEP]: 'demoWorkspaceTheme.linkKeep',
  on: 'demoWorkspaceTheme.linkOn',
  off: 'demoWorkspaceTheme.linkOff',
} as const;

type ShellId = keyof typeof SHELL_LABELS;

/** The link's `workspaceShell` option for a choice; none for `keep`. */
function workspaceShellOf(
  id: ShellId,
  name: string
): { on: boolean; name?: string } | undefined {
  if (id === KEEP) return undefined;
  return id === 'on' ? { on: true, name } : { on: false };
}

const THEME_LABELS = {
  [KEEP]: 'demoSettings.linkThemeKeep',
  light: 'demoSettings.linkThemeLight',
  dark: 'demoSettings.linkThemeDark',
} as const;

type ThemeId = keyof typeof THEME_LABELS;

function isThemeRequest(
  id: ThemeId
): id is Exclude<ThemeId, typeof KEEP> & DemoThemeRequest {
  return id !== KEEP;
}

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
  const [{ chaptersFor }, { bootPersona }, { personaParams }] =
    await Promise.all([
      import('../agent/scripts'),
      import('../agent/persona/current'),
      import('../agent/persona/persona'),
    ]);
  // Titles name the brand's persona ("Kira lernt: …").
  const named = personaParams(bootPersona());
  return chaptersFor(isTouchDevice()).map((chapter) => ({
    id: chapter.id,
    label: t(chapter.titleKey, named),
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
  const [theme, setTheme] = createSignal<ThemeId>(KEEP);
  // The presenter's own focus mode goes into the link unless it is `classic`.
  const [focus, setFocus] = createSignal<string>(
    demoFocusMode() === 'classic' ? KEEP : demoFocusMode()
  );
  const [ui, setUi] = createSignal(MACRO_UI);
  const [tabs, setTabs] = createSignal<TabsId>(KEEP);
  const [shell, setShell] = createSignal<ShellId>(KEEP);
  const [shellName, setShellName] = createSignal('');
  const [presetId, setPresetId] = createSignal(OWN_CHOICE);
  const preset = () =>
    DEMO_LINK_PRESETS.find((entry) => entry.id === presetId());
  const presetHint = () => {
    const ready = preset();
    return ready ? t(ready.descriptionKey) : undefined;
  };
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
  const themeOptions = createMemo<Option[]>(() =>
    (Object.keys(THEME_LABELS) as ThemeId[]).map((id) => ({
      id,
      label: t(THEME_LABELS[id]),
    }))
  );
  const focusOptions = createMemo<Option[]>(() => [
    { id: KEEP, label: t('demoFocus.linkKeep') },
    ...DEMO_FOCUS_MODES.map((id) => ({
      id,
      label: t(FOCUS_MODE_LABELS[id].label),
    })),
  ]);
  const tabsOptions = createMemo<Option[]>(() =>
    (Object.keys(TABS_LABELS) as TabsId[]).map((id) => ({
      id,
      label: t(TABS_LABELS[id]),
    }))
  );
  const shellOptions = createMemo<Option[]>(() =>
    (Object.keys(SHELL_LABELS) as ShellId[]).map((id) => ({
      id,
      label: t(SHELL_LABELS[id]),
    }))
  );
  const uiOptions = createMemo<Option[]>(() => [
    { id: MACRO_UI, label: t('demoSettings.linkUiMacro') },
    ...VARIANTS.map((variant) => ({
      id: variant.id,
      label: t(variant.nameKey),
    })),
  ]);
  const presetOptions = createMemo<Option[]>(() => [
    { id: OWN_CHOICE, label: t('demoSettings.linkPresetOwn') },
    ...DEMO_LINK_PRESETS.filter(
      ({ options }) => !options.brand || demoKitOffered(options.brand)
    ).map((entry) => ({
      id: entry.id,
      label: t(entry.labelKey),
    })),
  ]);
  const speedOptions = createMemo<Option[]>(() =>
    AGENT_SPEED_STEPS.map((step) => ({ id: step.id, label: t(step.labelKey) }))
  );

  /** The team's link carries the demo tools; the public one stays plain. */
  const link = (audience: Exclude<Audience, 'view'> = 'team') => {
    const ready = preset();
    if (ready) return presetLink(location.href, ready, { corner: DEMO_PAGES });
    const startId = start();
    const themeId = theme();
    const focusId = focus();
    return demoLink(location.href, demoChoice(), {
      focus: isDemoFocusMode(focusId) ? focusId : undefined,
      brand: withBrand() ? (branded() ? kit().id : 'macro') : undefined,
      start: isStartFlow(startId) ? startId : undefined,
      language: withLanguage() ? language() : undefined,
      theme: isThemeRequest(themeId) ? themeId : undefined,
      tour: agent() === NO_AGENT ? undefined : agent(),
      tourSpeed: agentSpeed(),
      route: withPage() ? currentRoute() : undefined,
      ui: ui() === MACRO_UI ? undefined : ui(),
      logo: presenterLogo(demoLogoVariant(), withBrand() && branded()),
      desktopTabs: desktopTabsOf(tabs()),
      workspaceShell: workspaceShellOf(shell(), shellName()),
      tools: audience === 'team',
      corner: DEMO_PAGES,
    });
  };

  /** A custom or edited kit travels with the link (`url-state/carry.ts`). */
  const carriedKit = () => {
    const current = kit();
    if (!withBrand() || !branded() || isBundledPreset(current)) return {};
    return {
      kit: compactKit(unwrap(current)) as unknown as Record<string, unknown>,
    };
  };

  const copy = async (audience: Audience) => {
    try {
      // The address names the live state before it is copied (`url-state/`).
      if (audience === 'view') flushUrlState();
      await navigator.clipboard.writeText(
        audience === 'view'
          ? await packedLink(currentViewLink(location.href))
          : await packedLink(link(audience), carriedKit())
      );
      toast.success(t(COPIED[audience]));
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
        <div class="flex shrink-0 flex-wrap items-center justify-end gap-1">
          <Button
            variant="secondary"
            size="xs"
            class="shrink-0"
            data-demo-settings-copy
            data-demo-share="team"
            tooltip={{ content: t('demoSettings.shareTeamHint') }}
            onClick={() => fireAndForget(copy('team'), 'demo-settings-link')}
          >
            <LinkIcon class="size-3.5 shrink-0" />
            {t('demoSettings.shareTeam')}
          </Button>
          <Button
            variant="ghost"
            size="xs"
            class="shrink-0"
            data-demo-share="everyone"
            tooltip={{ content: t('demoSettings.shareEveryoneHint') }}
            onClick={() =>
              fireAndForget(copy('everyone'), 'demo-settings-link')
            }
          >
            {t('demoSettings.shareEveryone')}
          </Button>
          <Button
            variant="ghost"
            size="xs"
            class="shrink-0"
            data-demo-share="view"
            tooltip={{ content: t('demoSettings.shareViewHint') }}
            onClick={() => fireAndForget(copy('view'), 'demo-settings-link')}
          >
            {t('demoSettings.shareView')}
          </Button>
        </div>
      </div>

      <Show when={expanded()}>
        <div id="demo-link-options" class="flex flex-col">
          <p class="text-xs text-ink-muted">{t('demoSettings.linkSubtitle')}</p>
          <Row label={t('demoSettings.linkPreset')} description={presetHint()}>
            <OptionSelect
              label={t('demoSettings.linkPreset')}
              data="preset"
              options={presetOptions()}
              value={presetId()}
              onChange={setPresetId}
            />
          </Row>
          <Show when={!preset()}>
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
              label={t('demoSettings.linkTheme')}
              description={t('demoSettings.linkThemeHint')}
            >
              <OptionSelect
                label={t('demoSettings.linkTheme')}
                data="theme"
                options={themeOptions()}
                value={theme()}
                onChange={(id) => setTheme(id as ThemeId)}
              />
            </Row>
            <Row label={t('demoFocus.title')}>
              <OptionSelect
                label={t('demoFocus.title')}
                data="focus"
                options={focusOptions()}
                value={focus()}
                onChange={setFocus}
              />
            </Row>
            <Row
              label={t('demoSettings.linkUi')}
              description={t('demoSettings.linkUiHint')}
            >
              <OptionSelect
                label={t('demoSettings.linkUi')}
                data="ui"
                options={uiOptions()}
                value={ui()}
                onChange={setUi}
              />
            </Row>
            <Row
              label={t('demoDesktopTabs.linkLabel')}
              description={t('demoDesktopTabs.linkHint')}
            >
              <OptionSelect
                label={t('demoDesktopTabs.linkLabel')}
                data="desktop-tabs"
                options={tabsOptions()}
                value={tabs()}
                onChange={(id) => setTabs(id as TabsId)}
              />
            </Row>
            <Row
              label={t('demoWorkspaceTheme.linkLabel')}
              description={t('demoWorkspaceTheme.linkHint')}
            >
              <OptionSelect
                label={t('demoWorkspaceTheme.linkLabel')}
                data="workspace-theme"
                options={shellOptions()}
                value={shell()}
                onChange={(id) => setShell(id as ShellId)}
              />
            </Row>
            <Show when={shell() === 'on'}>
              <Row label={t('demoWorkspaceTheme.nameLabel')}>
                <Input
                  size="sm"
                  class="w-40"
                  data-demo-link="workspace-theme-name"
                  aria-label={t('demoWorkspaceTheme.nameLabel')}
                  placeholder={t('workspaceShell.defaultName')}
                  maxLength={WORKSPACE_SHELL_NAME_MAX_LENGTH}
                  value={shellName()}
                  onInput={(event) => setShellName(event.currentTarget.value)}
                />
              </Row>
            </Show>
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
          </Show>
          <code
            data-demo-link-preview
            class="mt-1 block max-h-16 overflow-y-auto break-all rounded-md bg-ink/4 px-2 py-1 text-[11px] text-ink-muted"
          >
            {link('team')}
          </code>
        </div>
      </Show>
    </section>
  );
}

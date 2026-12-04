// "Demo anpassen / Tailor the demo": the section of the demo controls where
// a presenter picks a preset, switches single parts, saves own presets and
// copies a link that carries the choice. The same content on desktop (the
// controls' popover) and on a phone (their sheet).
import { SettingsRow } from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import CaretDownIcon from '@icon/system/regular/caret-down.svg';
import LinkIcon from '@icon/system/regular/link.svg';
import { Button, cn, Input, Select, ToggleSwitch } from '@ui';
import { createMemo, createSignal, For, Show } from 'solid-js';
import { DEMO_TOOLS } from '../tools';
import { choiceLink } from './choice';
import {
  DEMO_PART_GROUPS,
  DEMO_PARTS,
  type DemoPart,
  type DemoPartGroup,
  partNeedsReload,
} from './parts';
import { DEMO_PRESETS, demoPreset } from './presets';
import {
  applyDemoPreset,
  deleteDemoCustomSet,
  demoChoice,
  demoCustomSets,
  demoReloadPending,
  demoSettingsReopened,
  renameDemoCustomSet,
  resetDemoChoice,
  saveDemoCustomSet,
  setDemoPartShown,
} from './state';

/** The picker's entry while the choice equals no preset. */
const OWN_SELECTION = 'own-selection';

type PresetOption = { id: string; label: string; description?: string };
type Naming = 'save' | 'rename';

const GROUP_LABELS = {
  start: 'demoSettings.groupStart',
  navigation: 'demoSettings.groupNavigation',
  ai: 'demoSettings.groupAi',
  integrations: 'demoSettings.groupIntegrations',
  demo: 'demoSettings.groupDemo',
} as const satisfies Record<DemoPartGroup, string>;

/** The parts this page can switch: the demo layer only with its tools on. */
function offeredParts(): readonly DemoPart[] {
  return DEMO_PARTS.filter((part) => DEMO_TOOLS || !part.toolsOnly);
}

function matches(part: DemoPart, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return true;
  return [t(part.labelKey), t(part.descriptionKey), part.id].some((text) =>
    text.toLocaleLowerCase().includes(needle)
  );
}

function PartRow(props: { part: DemoPart }) {
  const shown = () => !demoChoice().hidden.includes(props.part.id);
  return (
    <SettingsRow
      class="min-h-0 gap-3 px-0 py-1.5"
      label={<span class="text-[13px]">{t(props.part.labelKey)}</span>}
      description={
        <span class="text-xs">
          {t(props.part.descriptionKey)}
          <Show when={partNeedsReload(props.part)}>
            {' '}
            <span data-demo-settings-reload class="text-ink">
              {t('demoSettings.needsReload')}
            </span>
          </Show>
        </span>
      }
    >
      <ToggleSwitch
        size="sm"
        aria-label={t(props.part.labelKey)}
        data-demo-settings-part={props.part.id}
        checked={shown()}
        onChange={(value) => setDemoPartShown(props.part.id, value)}
      />
    </SettingsRow>
  );
}

function PartGroups(props: { query: string }) {
  const groups = () =>
    DEMO_PART_GROUPS.map((group) => ({
      group,
      parts: offeredParts().filter(
        (part) => part.group === group && matches(part, props.query)
      ),
    })).filter((entry) => entry.parts.length > 0);
  return (
    <Show
      when={groups().length > 0}
      fallback={
        <p data-demo-settings-empty class="py-2 text-xs text-ink-muted">
          {t('demoSettings.searchEmpty', { query: props.query.trim() })}
        </p>
      }
    >
      <For each={groups()}>
        {(entry) => (
          <div
            role="group"
            aria-labelledby={`demo-settings-group-${entry.group}`}
            data-demo-settings-group={entry.group}
            class="flex flex-col"
          >
            <div
              id={`demo-settings-group-${entry.group}`}
              class="pt-2 text-[11px] font-medium uppercase tracking-wide text-ink-extra-muted"
            >
              {t(GROUP_LABELS[entry.group])}
            </div>
            <For each={entry.parts}>{(part) => <PartRow part={part} />}</For>
          </div>
        )}
      </For>
    </Show>
  );
}

/** The inline form that names a new own preset or renames one. */
function NameForm(props: {
  initial: string;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = createSignal(props.initial);
  return (
    <form
      data-demo-settings-name-form
      class="flex items-center gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (name().trim()) props.onSubmit(name());
      }}
    >
      <Input
        size="sm"
        class="min-w-0 flex-1"
        aria-label={t('demoSettings.presetName')}
        placeholder={t('demoSettings.presetName')}
        value={name()}
        onInput={(event) => setName(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          // Escape leaves the form, not the demo controls around it.
          event.stopPropagation();
          props.onCancel();
        }}
        ref={(element) => queueMicrotask(() => element.focus())}
      />
      <Button
        type="submit"
        variant="secondary"
        size="xs"
        disabled={!name().trim()}
      >
        {t('demoSettings.save')}
      </Button>
      <Button variant="ghost" size="xs" onClick={() => props.onCancel()}>
        {t('demoSettings.cancel')}
      </Button>
    </form>
  );
}

async function copyLink(): Promise<void> {
  const link = choiceLink(location.href, demoChoice());
  try {
    await navigator.clipboard.writeText(link);
    toast.success(t('demoSettings.linkCopied'));
  } catch {
    toast.failure(t('demoSettings.linkCopyFailed'));
  }
}

export function DemoSettingsSection() {
  const [expanded, setExpanded] = createSignal(demoSettingsReopened());
  const [query, setQuery] = createSignal('');
  const [naming, setNaming] = createSignal<Naming>();

  const hiddenCount = () =>
    offeredParts().filter((part) => demoChoice().hidden.includes(part.id))
      .length;
  const selectedId = () => demoChoice().preset ?? OWN_SELECTION;
  const selectedSet = () =>
    demoCustomSets().find((set) => set.id === demoChoice().preset);

  // Kept stable while only switches change: a new options array makes the
  // picker assert its selection again.
  const named = createMemo(() => demoChoice().preset !== undefined);
  const options = createMemo<PresetOption[]>(() => [
    ...DEMO_PRESETS.map((preset) => ({
      id: preset.id,
      label: t(preset.labelKey),
      description: t(preset.descriptionKey),
    })),
    ...demoCustomSets().map((set) => ({ id: set.id, label: set.name })),
    ...(named()
      ? []
      : [{ id: OWN_SELECTION, label: t('demoSettings.presetOwn') }]),
  ]);
  const selected = () =>
    options().find((option) => option.id === selectedId()) ?? options()[0];
  const description = () => {
    const preset = demoPreset(selectedId());
    return preset ? t(preset.descriptionKey) : undefined;
  };

  const submitName = (name: string) => {
    const set = selectedSet();
    if (naming() === 'rename' && set) renameDemoCustomSet(set.id, name);
    else saveDemoCustomSet(name);
    setNaming(undefined);
  };

  return (
    <section
      data-demo-settings
      data-hidden-count={hiddenCount()}
      aria-labelledby="demo-settings-title"
      class="flex flex-col gap-2 px-2 py-1.5"
    >
      <div class="flex items-start justify-between gap-2">
        <div class="flex min-w-0 flex-col">
          <h3 id="demo-settings-title" class="text-[13px] font-medium text-ink">
            {t('demoSettings.title')}
          </h3>
          <p data-demo-settings-count class="text-xs text-ink-muted">
            <Show
              when={hiddenCount() > 0}
              fallback={t('demoSettings.nothingHidden')}
            >
              {t('demoSettings.hiddenCount', { count: hiddenCount() })}
            </Show>
          </p>
        </div>
        <Button
          variant="ghost"
          size="xs"
          class="shrink-0"
          data-demo-settings-reset
          disabled={hiddenCount() === 0}
          onClick={() => resetDemoChoice()}
        >
          {t('demoSettings.reset')}
        </Button>
      </div>

      <Select<PresetOption>
        class="w-full min-w-0"
        options={options()}
        optionValue="id"
        optionTextValue="label"
        value={selected()}
        onChange={(option) => {
          if (!option || option.id === selectedId()) return;
          if (option.id !== OWN_SELECTION) applyDemoPreset(option.id);
        }}
        disallowEmptySelection
        itemComponent={(itemProps) => (
          <Select.Item item={itemProps.item}>
            <span class="min-w-0 flex-1">
              <Select.ItemLabel class="block truncate">
                {itemProps.item.rawValue.label}
              </Select.ItemLabel>
              <Show when={itemProps.item.rawValue.description}>
                {(text) => (
                  <span class="block whitespace-normal text-xs text-ink-muted">
                    {text()}
                  </span>
                )}
              </Show>
            </span>
            <Select.ItemIndicator />
          </Select.Item>
        )}
      >
        <Select.Trigger
          aria-label={t('demoSettings.preset')}
          data-demo-settings-preset={selectedId()}
          class="w-full"
        >
          <Select.Value<PresetOption>>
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
      <Show when={description()}>
        {(text) => <p class="text-xs text-ink-muted">{text()}</p>}
      </Show>

      <div class="flex flex-wrap items-center gap-1.5">
        <Button
          variant="secondary"
          size="xs"
          data-demo-settings-copy
          tooltip={{ content: t('demoSettings.copyLinkHint') }}
          onClick={() => fireAndForget(copyLink(), 'demo-settings-link')}
        >
          <LinkIcon class="size-3.5 shrink-0" />
          {t('demoSettings.copyLink')}
        </Button>
        <Show when={!named() && hiddenCount() > 0}>
          <Button
            variant="ghost"
            size="xs"
            data-demo-settings-save
            onClick={() => setNaming('save')}
          >
            {t('demoSettings.savePreset')}
          </Button>
        </Show>
        <Show when={selectedSet()}>
          <Button
            variant="ghost"
            size="xs"
            data-demo-settings-rename
            onClick={() => setNaming('rename')}
          >
            {t('demoSettings.renamePreset')}
          </Button>
          <Button
            variant="danger-ghost"
            size="xs"
            data-demo-settings-delete
            onClick={() => {
              const set = selectedSet();
              if (set) deleteDemoCustomSet(set.id);
              setNaming(undefined);
            }}
          >
            {t('demoSettings.deletePreset')}
          </Button>
        </Show>
      </div>
      <Show when={naming()} keyed>
        {(mode) => (
          <NameForm
            initial={mode === 'rename' ? (selectedSet()?.name ?? '') : ''}
            onSubmit={submitName}
            onCancel={() => setNaming(undefined)}
          />
        )}
      </Show>

      <Show when={demoReloadPending()}>
        <p role="status" data-demo-settings-reloading class="text-xs text-ink">
          {t('demoSettings.reloading')}
        </p>
      </Show>

      <Button
        variant="ghost"
        size="xs"
        class="self-start"
        data-demo-settings-toggle
        aria-expanded={expanded()}
        aria-controls="demo-settings-parts"
        onClick={() => setExpanded((open) => !open)}
      >
        <CaretDownIcon
          class={cn(
            'size-3.5 shrink-0 -rotate-90 transition-transform',
            expanded() && 'rotate-0'
          )}
        />
        {t('demoSettings.parts')}
      </Button>
      <Show when={expanded()}>
        <div id="demo-settings-parts" class="flex flex-col">
          <Input
            type="search"
            size="sm"
            class="w-full"
            data-demo-settings-search
            aria-label={t('demoSettings.search')}
            placeholder={t('demoSettings.search')}
            value={query()}
            onInput={(event) => setQuery(event.currentTarget.value)}
          />
          <PartGroups query={query()} />
        </div>
      </Show>
    </section>
  );
}

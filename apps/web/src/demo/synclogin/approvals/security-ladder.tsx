import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import {
  SettingsCard,
  SettingsRow,
  SettingsSection,
} from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { Badge, Button, Select } from '@ui';
import { For, Show } from 'solid-js';
import {
  levelBadgeVariant,
  levelHint,
  levelLabel,
  methodLabel,
} from './labels';
import {
  availableMethods,
  DEFAULT_LADDER,
  LEVELS,
  type Level,
  ladder,
  type Method,
  resetLadder,
  setLevelMethod,
} from './ladder';

type MethodOption = { id: Method; label: string };

/*
 * Settings › SyncLogin › Sicherheitsstufen (SyncLogin demo). The ladder:
 * Quick, Standard and Critical, each with the confirmation it asks for. The
 * choice applies to the approvals in Settings › Freigaben at once. Settings
 * rows and Macro's Select; the state lives in the page (`./ladder`). Demo
 * tools only.
 */
function SecurityLadderContent() {
  const options = (): MethodOption[] =>
    availableMethods().map((id) => ({ id, label: methodLabel(id) }));

  const changed = () =>
    LEVELS.some((level) => ladder[level] !== DEFAULT_LADDER[level]);

  return (
    <SettingsSection
      title={t('demoSynclogin.ladderTitle')}
      description={t('demoSynclogin.ladderDescription')}
      actions={
        <Show when={changed()}>
          <Button variant="ghost" size="sm" onClick={resetLadder}>
            {t('demoSynclogin.ladderReset')}
          </Button>
        </Show>
      }
    >
      <SettingsCard>
        <For each={LEVELS}>
          {(level) => (
            <SettingsRow
              stackOnNarrow
              label={
                <span class="flex items-center gap-2">
                  <Badge variant={levelBadgeVariant(level)} size="xs">
                    {levelLabel(level)}
                  </Badge>
                </span>
              }
              description={levelHint(level)}
            >
              <MethodSelect level={level} options={options()} />
            </SettingsRow>
          )}
        </For>
      </SettingsCard>
    </SettingsSection>
  );
}

function MethodSelect(props: { level: Level; options: MethodOption[] }) {
  const selected = () =>
    props.options.find((option) => option.id === ladder[props.level]) ??
    props.options[0];
  return (
    <Select<MethodOption>
      class="w-56 min-w-0 shrink-0"
      options={props.options}
      optionValue="id"
      optionTextValue="label"
      value={selected()}
      onChange={(option) => {
        if (option && option.id !== ladder[props.level]) {
          setLevelMethod(props.level, option.id);
        }
      }}
      disallowEmptySelection
      itemComponent={(itemProps) => (
        <Select.Item item={itemProps.item}>
          <Select.ItemLabel class="min-w-0 flex-1 truncate">
            {itemProps.item.rawValue.label}
          </Select.ItemLabel>
          <Select.ItemIndicator />
        </Select.Item>
      )}
    >
      <Select.Trigger
        aria-label={t('demoSynclogin.ladderMethodFor', {
          level: levelLabel(props.level),
        })}
        data-synclogin-ladder={props.level}
        class="w-full"
      >
        <Select.Value<MethodOption>>
          {(state) => (
            <span class="truncate">{state.selectedOption().label}</span>
          )}
        </Select.Value>
        <Select.Icon />
      </Select.Trigger>
      <Select.Content class="min-w-56 max-w-[calc(100vw-1rem)]">
        <Select.Listbox />
      </Select.Content>
    </Select>
  );
}

/**
 * The security ladder: which confirmation each level asks for. Renders
 * nothing outside demo tools.
 */
export function SecurityLadderSection() {
  return (
    <Show when={DEMO_MODE && DEMO_TOOLS}>
      <SecurityLadderContent />
    </Show>
  );
}

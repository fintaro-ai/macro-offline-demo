import { t } from '@app/lib/i18n';
import { createMemo, Show } from 'solid-js';
import { SettingsSelect } from '../../settings/components/settings-select';
import {
  SettingsCard,
  SettingsRow,
  SettingsSection,
} from '../../settings/primitives';
import type { CalendarSharing } from '../core/model';

export function calendarSharingOptions(): {
  id: CalendarSharing;
  name: string;
  description: string;
}[] {
  return [
    {
      id: 'busy_only',
      name: t('calendar.sharingBusy'),
      description: t('calendar.sharingBusyHint'),
    },
    {
      id: 'all',
      name: t('calendar.sharingDetails'),
      description: t('calendar.sharingDetailsHint'),
    },
    {
      id: 'none',
      name: t('calendar.sharingNothing'),
      description: t('calendar.sharingNothingHint'),
    },
  ];
}

export function TeamSharingSettings(props: {
  hasTeam: boolean;
  teamLoading: boolean;
  sharing: CalendarSharing | undefined;
  error: boolean;
  onChange: (sharing: CalendarSharing) => void;
  onRetry: () => void;
}) {
  const choices = createMemo(calendarSharingOptions);
  const choice = () => choices().find((option) => option.id === props.sharing);
  const noTeamLabel = () => {
    if (props.teamLoading) return t('channelView.loadingTeam');
    if (props.error) return t('calendar.teamSharingUnavailable');
    return t('calendar.joinTeamToShare');
  };
  return (
    <SettingsSection
      title={t('calendar.teamSharing')}
      description={t('calendar.teamSharingHint')}
    >
      <SettingsCard>
        <Show
          when={props.hasTeam}
          fallback={
            <SettingsRow label={noTeamLabel()}>
              <Show when={props.error}>
                <button
                  type="button"
                  class="text-xs underline"
                  onClick={props.onRetry}
                >
                  {t('calendar.retry')}
                </button>
              </Show>
            </SettingsRow>
          }
        >
          <SettingsRow
            label={t('calendar.shareWithTeammates')}
            description={
              props.error
                ? t('calendar.sharingLoadFailed')
                : choice()?.description
            }
            stackOnNarrow
          >
            <Show
              when={!props.error}
              fallback={
                <button
                  type="button"
                  class="text-xs underline"
                  onClick={props.onRetry}
                >
                  {t('calendar.retry')}
                </button>
              }
            >
              <SettingsSelect
                label={t('calendar.shareWithTeammates')}
                class="w-44 min-w-0"
                options={choices()}
                value={props.sharing}
                placeholder={t('common.loading')}
                disabled={props.sharing === undefined}
                onChange={(id) => {
                  const next = choices().find((option) => option.id === id);
                  if (next) props.onChange(next.id);
                }}
              />
            </Show>
          </SettingsRow>
        </Show>
      </SettingsCard>
    </SettingsSection>
  );
}

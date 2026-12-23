import { t } from '@app/lib/i18n';
import { Button } from '@ui';
import { For, Show } from 'solid-js';

export type ManagedMeeting = {
  id: string;
  title: string;
  url: string;
  shareToken: string;
  active: boolean;
};

export function MeetingList(props: {
  meetings: ManagedMeeting[];
  revokingId?: string;
  confirmId?: string;
  onJoin: (meeting: ManagedMeeting) => void;
  onCopy: (meeting: ManagedMeeting) => void;
  onRequestRevoke: (id: string | undefined) => void;
  onRevoke: (id: string) => void;
}) {
  return (
    <div class="ph-no-capture flex flex-col divide-y divide-edge-muted">
      <For each={props.meetings}>
        {(meeting) => (
          <div class="py-4 flex flex-col gap-3">
            <div class="flex items-center justify-between gap-3">
              <span class="font-medium text-ink truncate">{meeting.title}</span>
              <Show when={meeting.active}>
                <span class="text-xs text-accent shrink-0">
                  {t('meetingsUi.inProgress')}
                </span>
              </Show>
            </div>
            <input
              aria-label={t('meetingsUi.linkFor', { title: meeting.title })}
              readOnly
              value={meeting.url}
              onFocus={(event) => event.currentTarget.select()}
              class="w-full rounded-lg border border-edge-muted bg-input px-3 py-2 text-xs text-ink-muted"
            />
            <Show
              when={props.confirmId === meeting.id}
              fallback={
                <div class="flex gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => props.onJoin(meeting)}
                  >
                    {t('meetingsUi.joinCall')}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => props.onCopy(meeting)}
                  >
                    {t('meetingsUi.copyLink')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    class="ml-auto"
                    onClick={() => props.onRequestRevoke(meeting.id)}
                  >
                    {t('meetingsUi.revokeLink')}
                  </Button>
                </div>
              }
            >
              <p class="text-xs text-ink-muted">{t('meetingsUi.revokeHint')}</p>
              <div class="flex gap-2 justify-end">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={props.revokingId === meeting.id}
                  onClick={() => props.onRequestRevoke(undefined)}
                >
                  {t('meetingsUi.keepLink')}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={props.revokingId === meeting.id}
                  onClick={() => props.onRevoke(meeting.id)}
                >
                  {props.revokingId === meeting.id
                    ? t('meetingsUi.revoking')
                    : t('meetingsUi.revokeLink')}
                </Button>
              </div>
            </Show>
          </div>
        )}
      </For>
    </div>
  );
}

import { t } from '@app/lib/i18n';
import User from '@icon/system/regular/user.svg';
import Users from '@icon/system/regular/users.svg';
import { Badge } from '@ui';
import { Show } from 'solid-js';
import type { SchedulingScope } from '../core/types';

export function OwnerBadge(props: { scope: SchedulingScope }) {
  return (
    <Badge
      variant="outline"
      size="sm"
      class="max-w-full font-normal"
      title={
        props.scope.teamId
          ? t('scheduling.teamOwner', { name: props.scope.name })
          : t('scheduling.personal')
      }
    >
      <Show
        when={props.scope.teamId}
        fallback={<User class="size-3 shrink-0" />}
      >
        <Users class="size-3 shrink-0" />
      </Show>
      <span class="truncate">
        {props.scope.teamId
          ? t('scheduling.teamOwner', { name: props.scope.name })
          : t('scheduling.personal')}
      </span>
    </Badge>
  );
}

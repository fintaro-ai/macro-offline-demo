import { t } from '@app/lib/i18n';
import type { EntityItem } from '@core/context/quickAccess';
import Pencil from '@icon/system/regular/pencil-simple.svg';
import Trash from '@icon/system/regular/trash-simple.svg';
import { Show } from 'solid-js';

/** Document actions only; built-in skills have no editable document. */
export function SkillActions(props: {
  item: EntityItem;
  onEdit: () => void;
  onDelete?: () => void;
}) {
  return (
    <div class="ml-2 flex shrink-0 items-center gap-1">
      <button
        type="button"
        aria-label={t('coreUi.editNamed', { name: props.item.data.name })}
        title={t('coreUi.editSkill')}
        class="rounded p-1 text-ink-muted hover:bg-hover hover:text-ink"
        on:click={(event) => {
          event.stopPropagation();
          props.onEdit();
        }}
      >
        <Pencil class="size-4" />
      </button>
      <Show when={props.onDelete}>
        <button
          type="button"
          aria-label={t('coreUi.deleteNamed', { name: props.item.data.name })}
          title={t('coreUi.deleteSkill')}
          class="rounded p-1 text-ink-muted hover:bg-hover hover:text-ink"
          on:click={(event) => {
            event.stopPropagation();
            props.onDelete?.();
          }}
        >
          <Trash class="size-4" />
        </button>
      </Show>
    </div>
  );
}

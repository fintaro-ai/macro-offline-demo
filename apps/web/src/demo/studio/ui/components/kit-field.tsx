import { debounce } from '@core/util/debounce';
import { TextField } from '@ui';
import { createSignal, onCleanup, Show } from 'solid-js';

const COMMIT_DELAY_MS = 250;

/**
 * A labelled text field bound to one value of the applied kit. Typing shows
 * at once; the kit (and with it the whole app) follows a moment later, so a
 * name is not re-applied on every keystroke.
 */
export function KitTextField(props: {
  label: string;
  description?: string;
  value: string;
  onCommit: (value: string) => void;
  multiline?: boolean;
  placeholder?: string;
  disabled?: boolean;
  class?: string;
}) {
  const [draft, setDraft] = createSignal(props.value);
  const commit = debounce(
    (value: string) => props.onCommit(value),
    COMMIT_DELAY_MS
  );
  onCleanup(() => commit.clear());

  const change = (value: string) => {
    setDraft(value);
    commit(value);
  };
  const flush = () => {
    commit.clear();
    if (draft() !== props.value) props.onCommit(draft());
  };

  return (
    <TextField
      class={props.class ?? 'flex w-full flex-col gap-1.5'}
      value={draft()}
      onChange={change}
      disabled={props.disabled}
    >
      <TextField.Label class="text-sm text-ink">{props.label}</TextField.Label>
      <Show
        when={props.multiline}
        fallback={
          <TextField.Input placeholder={props.placeholder} onBlur={flush} />
        }
      >
        <TextField.TextArea
          autoResize
          rows={3}
          placeholder={props.placeholder}
          onBlur={flush}
        />
      </Show>
      <Show when={props.description}>
        <TextField.Description class="text-xs text-ink-muted">
          {props.description}
        </TextField.Description>
      </Show>
    </TextField>
  );
}

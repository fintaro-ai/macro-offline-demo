/**
 * S6, the connected session's controls: who is live, the pointer switch, the
 * notes and End. The desktop rail popover, the phone island's sheet and the
 * demo controls render the same component.
 */
import { t } from '@app/lib/i18n';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { Avatar, AvatarGroup, Button, cn, TextField, ToggleSwitch } from '@ui';
import { createEffect, For, on, Show } from 'solid-js';
import {
  type LiveTogether,
  NOTE_COUNTER_FROM,
  NOTE_LIMIT,
  routeLabel,
} from './bridge';

/** Device A and device B, B in the brand's accent like its pointer. */
export function LivePair() {
  return (
    <AvatarGroup size="md">
      <Avatar size="lg">
        <Avatar.Fallback>A</Avatar.Fallback>
      </Avatar>
      <span
        data-slot="avatar"
        class="flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-medium"
        style={{
          background: 'var(--color-brand-accent, var(--color-accent))',
          color: '#fff',
        }}
      >
        B
      </span>
    </AvatarGroup>
  );
}

/**
 * Answers a request for the note field when controls open: their popover or
 * sheet calls this from its open autofocus, so its own first control (the
 * pointer switch) does not take focus instead.
 */
export function focusRequestedNote(
  live: LiveTogether,
  event: Event,
  root: HTMLElement | undefined
) {
  if (!live.claimNoteFocus()) return;
  const field = root?.querySelector<HTMLElement>('[data-demo-live-note-input]');
  if (!field) return;
  event.preventDefault();
  field.focus();
}

export function LiveSessionControls(props: {
  live: LiveTogether;
  class?: string;
  /** Rows of notes shown before the list scrolls. */
  compact?: boolean;
  /**
   * These controls answer "Antworten" while they are already open (the rail
   * popover, the phone sheet); the demo controls' copy never takes focus.
   */
  ownsNoteFocus?: boolean;
}) {
  const live = props.live;
  const device = () => live.peerName();
  let field: HTMLTextAreaElement | undefined;
  let list: HTMLDivElement | undefined;

  // "Antworten" while these controls are open already (external DOM). When
  // the request opens them, their opener's autofocus answers it instead.
  createEffect(
    on(
      () => live.state.noteFocus,
      (wanted) => {
        if (wanted && props.ownsNoteFocus && live.claimNoteFocus())
          field?.focus();
      },
      { defer: true }
    )
  );
  createEffect(
    on(
      () => live.state.notes.length,
      () =>
        queueMicrotask(() => {
          if (list) list.scrollTop = list.scrollHeight;
        })
    )
  );

  const send = () => {
    if (live.sendNote(live.state.draft)) field?.focus();
  };

  return (
    <div class={cn('flex flex-col gap-3', props.class)} data-demo-live-controls>
      <div class="flex items-center gap-3">
        <LivePair />
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-medium text-ink">
            {t('demoLiveTogether.liveWith', { device: device() })}
          </p>
          <Show when={routeLabel(live.state.status)}>
            {(label) => (
              <p class="truncate text-xs text-ink-muted">{label()}</p>
            )}
          </Show>
        </div>
      </div>

      <div class="flex flex-col gap-1">
        <ToggleSwitch
          size="md"
          checked={live.state.pointerOn}
          onChange={(on) => live.setPointer(on)}
          label={t('demoLiveTogether.pointer')}
          labelClass="text-sm text-ink"
          class="flex w-full flex-row-reverse items-center justify-between gap-3"
          data-demo-live-pointer
        />
        <p class="text-xs leading-5 text-ink-muted">
          {t('demoLiveTogether.pointerHint', { device: device() })}
        </p>
      </div>

      <div class="flex flex-col gap-2 border-t border-edge-muted pt-3">
        <p class="text-xs font-medium uppercase tracking-wide text-ink-extra-muted">
          {t('demoLiveTogether.notes')}
        </p>
        <div
          ref={(element) => (list = element)}
          class={cn(
            'flex flex-col gap-1.5 overflow-y-auto',
            props.compact ? 'max-h-36' : 'max-h-56'
          )}
          aria-live="polite"
          data-demo-live-notes
        >
          <Show
            when={live.state.notes.length > 0}
            fallback={
              <p class="text-sm text-ink-extra-muted">
                {t('demoLiveTogether.noNotes')}
              </p>
            }
          >
            <For each={live.state.notes}>
              {(note) => (
                <div
                  class={cn(
                    'max-w-[85%] rounded-2xl px-3 py-1.5 text-sm wrap-anywhere whitespace-pre-wrap',
                    note.from === 'me'
                      ? 'self-end bg-ink/6 text-ink'
                      : 'self-start bg-accent/12 text-ink'
                  )}
                  data-demo-live-note={note.from}
                >
                  <span class="sr-only">
                    {note.from === 'me' ? t('demoLiveTogether.you') : device()}:{' '}
                  </span>
                  {note.text}
                </div>
              )}
            </For>
          </Show>
        </div>
        <TextField
          value={live.state.draft}
          onChange={(value) => live.setDraft(value)}
          class="flex flex-col gap-1"
        >
          <TextField.Label class="sr-only">
            {t('demoLiveTogether.notePlaceholder', { device: device() })}
          </TextField.Label>
          <TextField.TextArea
            ref={(element: HTMLTextAreaElement) => (field = element)}
            autoResize
            rows={2}
            maxLength={NOTE_LIMIT}
            placeholder={t('demoLiveTogether.notePlaceholder', {
              device: device(),
            })}
            class="text-base sm:text-sm"
            data-demo-live-note-input
            onKeyDown={(event: KeyboardEvent) => {
              // Enter sends on desktop; touch keeps Enter for a new line.
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.isComposing &&
                !isTouchDevice()
              ) {
                event.preventDefault();
                send();
              }
            }}
          />
        </TextField>
        <div class="flex items-center justify-end gap-2">
          {/* Only near the limit: short notes need no count. */}
          <Show when={live.state.draft.length >= NOTE_COUNTER_FROM}>
            <span
              class={cn(
                'mr-auto text-xs tabular-nums text-ink-extra-muted',
                live.state.draft.length >= NOTE_LIMIT && 'text-failure'
              )}
              data-demo-live-counter
            >
              {t('demoLiveTogether.counter', {
                count: live.state.draft.length,
              })}
            </span>
          </Show>
          <Button
            size="sm"
            variant="secondary"
            disabled={!live.state.draft.trim()}
            onClick={send}
            data-demo-live-send
          >
            {t('demoLiveTogether.send')}
          </Button>
        </div>
      </div>

      <Button
        variant="danger"
        size="sm"
        class="self-start"
        onClick={() => live.end()}
        data-demo-live-end
      >
        {t('demoLiveTogether.endSession')}
      </Button>
    </div>
  );
}

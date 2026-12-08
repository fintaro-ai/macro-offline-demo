import { t } from '@app/lib/i18n';
import CircleNotchIcon from '@icon/system/regular/circle-notch.svg';
import FileTextIcon from '@icon/system/regular/file-text.svg';
import XIcon from '@icon/system/regular/x.svg';
import { useQuery } from '@tanstack/solid-query';
import { For, Match, onCleanup, onMount, Switch } from 'solid-js';
import { Portal } from 'solid-js/web';
import { brainNoteOptions } from '../../queries/brain/brain';
import { NoteMarkdown } from './markdown';

/** Preview popup for a brain note (product rule: preview first, don't jump away). */
export function NotePreview(props: { pfad: string; onClose: () => void }) {
  const note = useQuery(() => brainNoteOptions(props.pfad));
  onMount(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') props.onClose();
    };
    window.addEventListener('keydown', esc);
    onCleanup(() => window.removeEventListener('keydown', esc));
  });
  return (
    <Portal>
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,0.25)] p-4 backdrop-blur-[6px]"
        onClick={() => props.onClose()}
        role="dialog"
        aria-modal="true"
        aria-label={t('workspaceBrain.notePreview')}
      >
        <div
          class="ws-card ws-glass-strong ws-fade-up max-h-[85dvh] w-full max-w-2xl overflow-y-auto p-6 text-ws-ink"
          onClick={(e) => e.stopPropagation()}
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-2 text-xs text-ws-muted">
              <FileTextIcon class="size-3.5" />
              <span class="font-mono">{props.pfad}</span>
            </div>
            <button
              type="button"
              onClick={() => props.onClose()}
              class="text-ws-muted hover:text-ws-ink"
              aria-label={t('workspaceBrain.close')}
            >
              <XIcon class="size-[18px]" />
            </button>
          </div>
          <Switch>
            <Match when={note.isPending}>
              <div class="flex items-center gap-2 py-10 text-sm text-ws-muted">
                <CircleNotchIcon class="size-[15px] animate-spin" />
                {t('workspaceBrain.loading')}
              </div>
            </Match>
            <Match when={note.isError}>
              <p class="py-8 text-sm text-ws-muted">
                {t('workspaceBrain.noteMissing')}
              </p>
            </Match>
            <Match when={note.isSuccess ? note.data : undefined}>
              {(d) => (
                <>
                  <h2 class="mt-3 text-xl font-semibold">{d().titel}</h2>
                  <p class="mt-1 text-xs text-ws-muted">
                    {t('workspaceBrain.noteByline', {
                      author: d().autor,
                      date: d().aktualisiert,
                    })}
                  </p>
                  <div
                    class="mt-2 flex flex-wrap items-center gap-1.5 text-xs"
                    aria-label={t('workspaceBrain.assignment')}
                  >
                    <span
                      class="ws-pill ws-pill-muted !text-[11px]"
                      title={t('workspaceBrain.departmentHint')}
                    >
                      {d().abteilungTitel ?? d().bereich}
                    </span>
                    <For each={d().projekte ?? []}>
                      {(id) => (
                        <span
                          class="ws-pill ws-pill-info !text-[11px]"
                          title={t('workspaceBrain.projectHint')}
                        >
                          {d().projektTitel?.[id] ?? id}
                        </span>
                      )}
                    </For>
                  </div>
                  <div class="mt-4 space-y-2 text-sm leading-relaxed">
                    <NoteMarkdown source={d().inhalt} />
                  </div>
                </>
              )}
            </Match>
          </Switch>
        </div>
      </div>
    </Portal>
  );
}

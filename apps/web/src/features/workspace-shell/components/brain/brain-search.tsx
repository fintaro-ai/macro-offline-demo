import { t } from '@app/lib/i18n';
import MagnifyingGlassIcon from '@icon/system/regular/magnifying-glass.svg';
import { useQuery } from '@tanstack/solid-query';
import { createSignal, For, Show } from 'solid-js';
import { brainSearchOptions } from '../../queries/brain/brain';
import type { BrainFilterWahl } from '../../queries/brain/types';
import { NotePreview } from './note-preview';

/** Search within the brain; a changed filter repeats the last search with the new narrowing. */
export function BrainSearch(props: { filter: BrainFilterWahl }) {
  const [frage, setFrage] = createSignal('');
  const [gesucht, setGesucht] = createSignal('');
  const [offen, setOffen] = createSignal<string | null>(null);
  const hits = useQuery(() =>
    brainSearchOptions(gesucht(), {
      abteilung: props.filter.abteilung,
      projekt: props.filter.projekt,
    })
  );
  const treffer = () =>
    hits.isPending || hits.isError ? undefined : hits.data;
  const eingegrenzt = () =>
    Boolean(props.filter.abteilung || props.filter.projekt);
  return (
    <div>
      <form
        class="relative"
        onSubmit={(e) => {
          e.preventDefault();
          if (frage().trim()) setGesucht(frage().trim());
        }}
      >
        <MagnifyingGlassIcon class="absolute left-3 top-1/2 size-[15px] -translate-y-1/2 text-ws-muted" />
        <input
          class="ws-input !pl-9"
          value={frage()}
          onInput={(e) => setFrage(e.currentTarget.value)}
          placeholder={t('workspaceBrain.searchPlaceholder')}
          aria-label={t('workspaceBrain.searchPlaceholder')}
        />
      </form>
      <ul class="mt-3 space-y-2">
        <Show when={treffer()?.length === 0}>
          <li class="text-sm text-ws-muted">
            {eingegrenzt()
              ? t('workspaceBrain.searchNothingNarrowed')
              : t('workspaceBrain.searchNothing')}
          </li>
        </Show>
        <Show when={hits.isError}>
          <li class="text-sm text-ws-warn" role="alert">
            {t('workspaceBrain.searchFailed')}
          </li>
        </Show>
        <For each={treffer()?.slice(0, 4)}>
          {(hit) => (
            <li>
              <button
                type="button"
                onClick={() => setOffen(hit.pfad)}
                class="w-full rounded-[10px] bg-ws-bg p-3 text-left text-sm transition hover:bg-ws-glass-strong"
              >
                <span class="block font-medium">{hit.titel}</span>
                <span class="mt-0.5 line-clamp-2 block text-xs text-ws-muted">
                  {hit.ausschnitt}
                </span>
                <span class="mt-1 block text-[11px] font-medium text-ws-accent-readable">
                  {t('workspaceBrain.openNoteArrow')}
                </span>
              </button>
            </li>
          )}
        </For>
      </ul>
      <Show when={offen()}>
        {(pfad) => <NotePreview pfad={pfad()} onClose={() => setOffen(null)} />}
      </Show>
    </div>
  );
}

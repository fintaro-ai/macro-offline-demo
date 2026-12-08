import { t } from '@app/lib/i18n';
import BookOpenIcon from '@icon/system/regular/book-open.svg';
import BuildingsIcon from '@icon/system/regular/buildings.svg';
import FileTextIcon from '@icon/system/regular/file-text.svg';
import KanbanIcon from '@icon/system/regular/kanban.svg';
import XIcon from '@icon/system/regular/x.svg';
import { cn } from '@ui/utils/classname';
import { createSignal, For, type JSX, Show } from 'solid-js';
import type {
  BrainBereich,
  BrainFilterWahl,
  BrainProjekt,
  BrainZuletzt,
} from '../../queries/brain/types';
import { BrainSearch } from './brain-search';
import { KnowledgeNet } from './knowledge-net';
import { NotePreview } from './note-preview';

/**
 * The brain narrowed by department and project — for search, knowledge net and
 * "recently changed". Only what the person may see appears anyway; the filters
 * narrow within it.
 */
export function BrainView(props: {
  abteilungen: BrainBereich[];
  projekte: BrainProjekt[];
  zuletzt: BrainZuletzt[];
  freigaben: JSX.Element;
}) {
  const [f, setF] = createSignal<BrainFilterWahl>({});
  const [offen, setOffen] = createSignal<string | null>(null);
  const abtTitel = () =>
    Object.fromEntries(props.abteilungen.map((a) => [a.id, a.titel]));
  const prTitel = () =>
    Object.fromEntries(props.projekte.map((p) => [p.id, p.titel]));
  const aktiv = () => Boolean(f().abteilung || f().projekt);
  const beschreibung = () =>
    [
      f().abteilung && abtTitel()[f().abteilung ?? ''],
      f().projekt && prTitel()[f().projekt ?? ''],
    ]
      .filter(Boolean)
      .join(' · ');
  const liste = () =>
    props.zuletzt
      .filter(
        (z) =>
          (!f().abteilung || z.bereich === f().abteilung) &&
          (!f().projekt || (z.projekte ?? []).includes(f().projekt ?? ''))
      )
      .slice(0, 8);
  const zeile = (z: BrainZuletzt) =>
    [
      z.bereich && abtTitel()[z.bereich],
      ...(z.projekte ?? []).map((id) => prTitel()[id]).filter(Boolean),
    ]
      .filter(Boolean)
      .join(' · ');

  return (
    <div class="grid grid-cols-[minmax(0,1fr)] gap-4 px-4 pb-8 md:px-8 @4xl:grid-cols-3">
      <section
        class="ws-card p-4 @4xl:col-span-3"
        aria-label={t('workspaceBrain.narrow')}
      >
        <div class="flex flex-col gap-3">
          <div
            class="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label={t('workspaceBrain.department')}
          >
            <span class="ws-eyebrow mr-1 flex w-24 shrink-0 items-center gap-1.5 !text-[10px]">
              <BuildingsIcon class="size-[13px]" />{' '}
              {t('workspaceBrain.department')}
            </span>
            <button
              type="button"
              class={cn('ws-pill', f().abteilung && 'ws-pill-muted')}
              aria-pressed={!f().abteilung}
              onClick={() => setF({ ...f(), abteilung: undefined })}
            >
              {t('workspaceBrain.all')}
            </button>
            <For each={props.abteilungen}>
              {(a) => (
                <button
                  type="button"
                  class={cn(
                    'ws-pill',
                    f().abteilung !== a.id && 'ws-pill-muted'
                  )}
                  aria-pressed={f().abteilung === a.id}
                  title={
                    a.voll === false
                      ? t('workspaceBrain.viaProjectHint')
                      : undefined
                  }
                  onClick={() =>
                    setF({
                      ...f(),
                      abteilung: f().abteilung === a.id ? undefined : a.id,
                    })
                  }
                >
                  {a.titel} <span class="opacity-60">· {a.dateien}</span>
                  <Show when={a.voll === false}>
                    <span class="opacity-60">
                      {' '}
                      · {t('workspaceBrain.viaProject')}
                    </span>
                  </Show>
                </button>
              )}
            </For>
          </div>
          <Show when={props.projekte.length > 0}>
            <div
              class="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label={t('workspaceBrain.project')}
            >
              <span class="ws-eyebrow mr-1 flex w-24 shrink-0 items-center gap-1.5 !text-[10px]">
                <KanbanIcon class="size-[13px]" /> {t('workspaceBrain.project')}
              </span>
              <button
                type="button"
                class={cn('ws-pill', f().projekt && 'ws-pill-muted')}
                aria-pressed={!f().projekt}
                onClick={() => setF({ ...f(), projekt: undefined })}
              >
                {t('workspaceBrain.all')}
              </button>
              <For each={props.projekte}>
                {(p) => (
                  <button
                    type="button"
                    class={cn(
                      'ws-pill',
                      f().projekt !== p.id && 'ws-pill-muted'
                    )}
                    aria-pressed={f().projekt === p.id}
                    onClick={() =>
                      setF({
                        ...f(),
                        projekt: f().projekt === p.id ? undefined : p.id,
                      })
                    }
                  >
                    {p.titel} <span class="opacity-60">· {p.dateien}</span>
                  </button>
                )}
              </For>
            </div>
          </Show>
          <p class="text-xs text-ws-muted">
            <Show
              when={aktiv()}
              fallback={
                props.projekte.length
                  ? t('workspaceBrain.seesWithProjects')
                  : t('workspaceBrain.seesOwn')
              }
            >
              {t('workspaceBrain.narrowedTo')}{' '}
              <b class="font-medium text-ws-ink">{beschreibung()}</b>{' '}
              {t('workspaceBrain.narrowedAppliesTo')}{' '}
              <button
                type="button"
                class="inline-flex items-center gap-1 font-medium text-ws-accent-readable hover:underline"
                onClick={() => setF({})}
              >
                <XIcon class="size-3" /> {t('workspaceBrain.resetFilter')}
              </button>
            </Show>
          </p>
        </div>
      </section>

      <section
        class="ws-card p-5 @4xl:col-span-2"
        aria-label={t('workspaceBrain.searchSection')}
      >
        <h2 class="mb-3 flex items-center gap-2 font-semibold">
          <BookOpenIcon class="size-[17px]" /> {t('workspaceBrain.searchTitle')}
        </h2>
        <BrainSearch filter={f()} />
      </section>
      {props.freigaben}
      <section
        class="ws-card p-5 @4xl:col-span-2"
        aria-label={t('workspaceBrain.netTitle')}
      >
        <h2 class="mb-1 font-semibold">{t('workspaceBrain.netTitle')}</h2>
        <p class="mb-3 text-sm text-ws-muted">{t('workspaceBrain.netText')}</p>
        <KnowledgeNet
          bereichTitel={abtTitel()}
          projektTitel={prTitel()}
          filter={f()}
        />
      </section>
      <section
        class="ws-card p-5"
        aria-label={t('workspaceBrain.recentSection')}
      >
        <h2 class="mb-3 font-semibold">{t('workspaceBrain.recentTitle')}</h2>
        <ul class="space-y-1">
          <For each={liste()}>
            {(z) => (
              <li>
                <button
                  type="button"
                  onClick={() => setOffen(z.pfad)}
                  class="flex w-full gap-2.5 rounded-lg px-1.5 py-1.5 text-left text-sm hover:bg-ws-glass-strong"
                >
                  <FileTextIcon class="mt-0.5 size-[15px] shrink-0 text-ws-muted" />
                  <span class="min-w-0">
                    <span class="block truncate font-medium">{z.titel}</span>
                    <span class="block truncate text-xs text-ws-muted">
                      {zeile(z)} · {z.autor} · {z.aktualisiert}
                    </span>
                  </span>
                </button>
              </li>
            )}
          </For>
          <Show when={liste().length === 0}>
            <li class="text-sm text-ws-muted">
              {t('workspaceBrain.recentEmpty')}
            </li>
          </Show>
        </ul>
      </section>
      <Show when={offen()}>
        {(pfad) => <NotePreview pfad={pfad()} onClose={() => setOffen(null)} />}
      </Show>
    </div>
  );
}

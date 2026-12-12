import { interfaceLanguage } from '@app/lib/i18n';
import Plus from '@icon/system/regular/plus.svg';
import Grid from '@icon/system/regular/squares-four.svg';
import Close from '@icon/system/regular/x.svg';
import { Button } from '@ui';
import { createSignal, For, onMount, Show } from 'solid-js';
import { DASHBOARD_BLOCKS } from '../handlers/documents-editors/generate/artifacts/dashboard-catalog';
import Catalog, { ChosenBlocks } from './catalog';
import { takeDayTemplate } from './launch';
import { setDashboardPane } from './state';

const templates = [
  {
    de: 'Mein Tag',
    en: 'My day',
    blocks: ['mail', 'tasks', 'calendar', 'notifications'],
  },
  { de: 'Standortvergleich', en: 'Locations', blocks: ['stornos', 'montage'] },
  {
    de: 'Vertrieb',
    en: 'Sales',
    blocks: ['companies', 'pipeline', 'regionen', 'umsatz'],
  },
  { de: 'Finanzen', en: 'Finance', blocks: ['cashflow', 'roi'] },
  {
    de: 'Büro',
    en: 'Office',
    blocks: ['contracts', 'booking-links', 'documents', 'routines'],
  },
  {
    de: 'Team',
    en: 'Team',
    blocks: ['tasks', 'channels', 'tasks-projects', 'umfrage'],
  },
];

export default function Generator(props: {
  draft: string;
  setDraft: (value: string) => void;
  focus: () => void;
  onClose?: () => void;
}) {
  const lang = () => (interfaceLanguage() === 'de' ? 'de' : 'en');
  const tr = (de: string, en: string) => (lang() === 'de' ? de : en);
  const [title, setTitle] = createSignal('');
  const [blocks, setBlocks] = createSignal<string[]>([]);
  const [generated, setGenerated] = createSignal('');
  const [custom, setCustom] = createSignal(false);
  const prompt = () => {
    const names = blocks()
      .map((id) => DASHBOARD_BLOCKS.find((b) => b.id === id)?.label[lang()])
      .map((name) => tr('„' + name + '“', '“' + name + '”'))
      .join(', ');
    const name =
      title()
        .replace(/[„“”"<>\n?]/g, '')
        .trim() || tr('Mein Dashboard', 'My dashboard');
    return names
      ? tr(
          'Erstelle das Dashboard „' + name + '“ mit ' + names + '.',
          'Create dashboard “' + name + '” with ' + names + '.'
        )
      : '';
  };
  function update() {
    // A hand-written prompt always wins over a template.
    if (props.draft && props.draft.trim() !== generated().trim()) {
      setCustom(true);
      return;
    }
    setGenerated(prompt());
    props.setDraft(prompt());
    setCustom(false);
  }
  function selectTemplate(entry: (typeof templates)[number]) {
    setTitle(entry[lang()]);
    setBlocks(entry.blocks);
    update();
  }
  onMount(() => {
    if (takeDayTemplate()) selectTemplate(templates[0]);
  });
  function change(ids: string[]) {
    setBlocks(ids);
    update();
  }
  function toggle(id: string) {
    setBlocks((old) =>
      old.includes(id) ? old.filter((b) => b !== id) : [...old, id]
    );
    update();
  }
  return (
    <div data-dashboard-picker class="flex min-w-0 flex-col gap-3 text-left">
      <div class="flex items-center gap-2">
        <Grid class="size-5 text-ink-muted" />
        <h2 class="flex-1 text-lg font-medium text-ink">
          {tr('Dashboard erstellen', 'Create dashboard')}
        </h2>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={tr('Generator schließen', 'Close generator')}
          onClick={() =>
            props.onClose ? props.onClose() : setDashboardPane(undefined)
          }
        >
          <Close class="size-4" />
        </Button>
      </div>
      <p class="text-sm text-ink-muted">
        {tr(
          'Wähle eine Vorlage oder kombiniere Bausteine. Sende den Entwurf im Chat, um ihn zu speichern.',
          'Describe a dashboard in chat or select a template. Send to open it beside the chat and save it under My dashboards.'
        )}
      </p>
      <div class="db-templates">
        <For each={templates}>
          {(entry, i) => (
            <button
              type="button"
              class="db-template"
              aria-pressed={blocks().join() === entry.blocks.join()}
              onClick={() => selectTemplate(entry)}
            >
              <svg
                width="100%"
                height="38"
                viewBox="0 0 124 38"
                fill="none"
                aria-hidden="true"
                class="text-accent"
              >
                <rect
                  x="1"
                  y="2"
                  width="32"
                  height="14"
                  rx="3"
                  fill="currentColor"
                  opacity=".14"
                />
                <rect
                  x="1"
                  y="21"
                  width="32"
                  height="14"
                  rx="3"
                  fill="currentColor"
                  opacity=".22"
                />
                <rect
                  x="6"
                  y="8"
                  width="15"
                  height="2"
                  rx="1"
                  fill="currentColor"
                />
                <rect
                  x="6"
                  y="27"
                  width="21"
                  height="2"
                  rx="1"
                  fill="currentColor"
                />
                <Show
                  when={i() === 0}
                  fallback={
                    <Show
                      when={i() % 2 === 1}
                      fallback={
                        <For
                          each={
                            i() === 2
                              ? [10, 18, 14, 24, 17, 29, 33]
                              : [17, 24, 8, 21, 15, 12, 26]
                          }
                        >
                          {(height, n) => (
                            <rect
                              x={43 + n() * 12}
                              y={36 - height}
                              width="8"
                              height={height}
                              rx="1.5"
                              opacity={0.4 + n() * 0.09}
                              fill="currentColor"
                            />
                          )}
                        </For>
                      }
                    >
                      <path
                        d={
                          i() === 1
                            ? 'M42 25 54 15 67 22 81 9 95 18 108 7 122 3'
                            : 'M42 11 55 18 68 13 83 21 97 14 110 22 122 9'
                        }
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linejoin="round"
                      />
                      <path
                        d="M42 32 54 26 67 28 81 21 95 24 108 16 122 18"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-dasharray="3 3"
                        opacity=".55"
                      />
                    </Show>
                  }
                >
                  <For each={[64, 42, 76, 53]}>
                    {(width, n) => (
                      <rect
                        x="44"
                        y={3 + n() * 9}
                        width={width}
                        height="5"
                        rx="1.5"
                        opacity={0.92 - n() * 0.15}
                        fill="currentColor"
                      />
                    )}
                  </For>
                </Show>
              </svg>
              <span class="max-w-full truncate font-medium">
                {entry[lang()]}
              </span>
            </button>
          )}
        </For>
      </div>
      <input
        class="w-full rounded-md border border-edge-muted bg-surface px-3 py-2 text-sm text-ink focus:outline-1 focus:outline-accent"
        maxLength={100}
        value={title()}
        onInput={(e) => {
          setTitle(e.currentTarget.value);
          update();
        }}
        aria-label={tr('Dashboard-Name', 'Dashboard name')}
        placeholder={tr('Dashboard-Name', 'Dashboard name')}
      />
      <div class="db-line">
        <strong class="text-sm font-medium">
          {tr('Bausteine', 'Blocks')}{' '}
          <span class="text-ink-muted">{blocks().length || ''}</span>
        </strong>
        <Catalog
          ids={blocks()}
          change={change}
          beforeOpenModule={props.onClose}
        />
      </div>
      <Show
        when={blocks().length}
        fallback={
          <div class="db-quick">
            <For each={['mail', 'tasks', 'calendar', 'companies', 'cashflow']}>
              {(id) => (
                <button type="button" onClick={() => toggle(id)}>
                  <Plus class="size-3" />
                  {DASHBOARD_BLOCKS.find((b) => b.id === id)?.label[lang()]}
                </button>
              )}
            </For>
          </div>
        }
      >
        <ChosenBlocks ids={blocks()} change={change} />
      </Show>
      <Show when={custom() && prompt()}>
        <Button
          variant="ghost"
          size="sm"
          class="self-start"
          onClick={() => {
            props.setDraft(prompt());
            setGenerated(prompt());
            setCustom(false);
            props.focus();
          }}
        >
          {tr('Entwurf durch Auswahl ersetzen', 'Replace draft with selection')}
        </Button>
      </Show>
      <p class="text-xs text-ink-muted">
        {tr(
          'Offline-Demo · Gespeicherte Modulwerte und feste Beispiele · Chat mit festen Befehlen',
          'Offline demo · Sample data · Rule-based selection.'
        )}
      </p>
    </div>
  );
}

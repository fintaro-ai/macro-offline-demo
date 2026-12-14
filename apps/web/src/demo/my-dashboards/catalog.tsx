import { interfaceLanguage } from '@app/lib/i18n';
import { useUserId } from '@core/context/user';
import Down from '@icon/system/regular/arrow-down.svg';
import Up from '@icon/system/regular/arrow-up.svg';
import ArrowOut from '@icon/system/regular/arrow-up-right.svg';
import Chart from '@icon/system/regular/chart-bar.svg';
import Check from '@icon/system/regular/check.svg';
import Search from '@icon/system/regular/magnifying-glass.svg';
import Plus from '@icon/system/regular/plus.svg';
import Grid from '@icon/system/regular/squares-four.svg';
import Close from '@icon/system/regular/x.svg';
import { Button } from '@ui';
import { createMemo, createResource, createSignal, For, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import {
  DASHBOARD_BLOCKS,
  EXAMPLE_BLOCKS,
  type ModuleMetric,
  moduleBlock,
} from '../handlers/documents-editors/generate/artifacts/dashboard-catalog';
import { DEMO_ORIGIN } from '../mode';
import { handleDemoRequest } from '../runtime/router';
import { useDashboardModules } from './modules';

const lang = () => (interfaceLanguage() === 'de' ? 'de' : 'en');
const tr = (de: string, en: string) => (lang() === 'de' ? de : en);
const label = (id: string) =>
  DASHBOARD_BLOCKS.find((b) => b.id === id)?.label[lang()] ?? id;
const descriptions: Record<string, [string, string]> = {
  home: ['Deine Startseite mit Widgets', 'Home and widgets'],
  finance: [
    'Belegprüfung, Konten und Planung',
    'Receipt review, accounts and planning',
  ],
  'for-you': ['Persönliche Vorschläge', 'Personal suggestions'],
  activity: ['Änderungen im Arbeitsbereich', 'Workspace activity'],
  contracts: ['Verträge und Unterschriften', 'Contracts and signatures'],
  passwords: [
    'Geschützter Tresor · keine Auswertung',
    'Protected vault · no analytics',
  ],
  connections: ['Verbundene Dienste verwalten', 'Manage connected services'],
  routines: ['Automatisierungen verwalten', 'Manage automations'],
  artifacts: ['HTML-Artefakte ansehen', 'Browse HTML artifacts'],
  'tasks-projects': ['Projekte in Aufgaben öffnen', 'View projects in Tasks'],
  stornos: ['Sechs Monate im Vergleich', 'Compare six months'],
  montage: [
    'Filialen A und B an acht Montagen',
    'Branches A and B on eight Mondays',
  ],
  umsatz: ['Vertragswert nach Monat', 'Won contracts by month'],
  pipeline: [
    'Chancen und gewichteter Auftragswert',
    'Opportunities and weighted sales',
  ],
  support: ['Neue und gelöste Tickets', 'New and resolved tickets'],
  projekte: ['Status des Projektportfolios', 'Project portfolio status'],
  cashflow: ['Liquiditätsplanung mit Szenarien', 'Cash flow scenarios'],
  roi: ['Kosten und Nutzen im ersten Jahr', 'First-year costs and benefits'],
  regionen: [
    'Offene Chancen in drei Regionen',
    'Opportunities in three regions',
  ],
  umfrage: ['Stimmen für den nächsten Teamtag', 'Votes for the next team day'],
};
const description = (id: string) =>
  descriptions[id] ? tr(...descriptions[id]) : label(id);
function folded(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f\s-]/g, '');
}

export function ChosenBlocks(props: {
  ids: string[];
  change: (ids: string[]) => void;
}) {
  const shift = (i: number, by: number) => {
    const next = props.ids.slice();
    next.splice(i + by, 0, ...next.splice(i, 1));
    props.change(next);
  };
  return (
    <div class="db-chosen">
      <For each={props.ids}>
        {(id, index) => (
          <div class="db-chosen-row" data-picked={id}>
            <span class="db-order">{index() + 1}</span>
            <span class="db-label">{label(id)}</span>
            <span class="db-tag">
              {moduleBlock(id)?.source[lang()] ?? tr('Beispiel', 'Sample')}
            </span>
            <button
              type="button"
              disabled={!index()}
              aria-label={label(id) + tr(' nach oben', ' up')}
              onClick={() => shift(index(), -1)}
            >
              <Up />
            </button>
            <button
              type="button"
              disabled={index() === props.ids.length - 1}
              aria-label={label(id) + tr(' nach unten', ' down')}
              onClick={() => shift(index(), 1)}
            >
              <Down />
            </button>
            <button
              type="button"
              aria-label={label(id) + tr(' entfernen', ' remove')}
              onClick={() =>
                props.change(props.ids.filter((other) => other !== id))
              }
            >
              <Close />
            </button>
          </div>
        )}
      </For>
    </div>
  );
}

export default function Catalog(props: {
  ids: string[];
  change: (ids: string[]) => void;
  editing?: boolean;
  disabled?: boolean;
  beforeOpenModule?: () => void;
}) {
  const modules = useDashboardModules();
  const viewer = useUserId();
  let dialog!: HTMLDialogElement;
  let input!: HTMLInputElement;
  let results!: HTMLDivElement;
  const [active, setActive] = createSignal(false);
  const [query, search] = createSignal('');
  const [tab, switchTo] = createSignal<'modules' | 'examples' | 'chosen'>(
    'modules'
  );
  const [staged, setStaged] = createSignal<string[]>([]);
  const ids = createMemo(() =>
    modules()
      .filter((m) => m.available && moduleBlock(m.id))
      .map((m) => m.id)
  );
  const [preview] = createResource(
    () =>
      active() &&
      viewer() &&
      ids().length > 0 &&
      JSON.stringify([viewer(), ids()]),
    async (key) => {
      const who = viewer();
      const r = await handleDemoRequest(
        new Request(DEMO_ORIGIN + '/dss/my-dashboards/preview', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-dashboard-viewer': who ?? '',
          },
          body: JSON.stringify({ blocks: ids() }),
        })
      ).catch(() => undefined);
      if (!r?.ok) return;
      const data: Record<string, ModuleMetric> = await r.json();
      return who === viewer() ? { key, data } : undefined;
    }
  );
  const metric = (id: string) => {
    const current = preview();
    return current?.key === JSON.stringify([viewer(), ids()])
      ? current.data[id]
      : undefined;
  };
  const busy = () => props.disabled || preview.loading;
  function choose(id: string) {
    setStaged((old) =>
      old.includes(id) ? old.filter((k) => k !== id) : [...old, id]
    );
  }
  function show() {
    setStaged([...props.ids]);
    search('');
    switchTo('modules');
    setActive(true);
    dialog.showModal();
    results.scrollTop = 0;
    if (window.innerWidth > 660) input.focus();
  }
  function apply() {
    if (busy() || !staged().length) return;
    props.change(staged());
    dialog.close();
  }
  function matches(id: string, name: string) {
    const block = moduleBlock(id);
    return [
      name,
      id,
      description(id),
      block?.label.de,
      block?.label.en,
      block?.source.de,
      block?.source.en,
      id === 'companies' ? 'crm kunden' : '',
      id === 'external' ? 'whatsapp' : '',
    ].some((field) => folded(field ?? '').includes(folded(query())));
  }
  const visible = createMemo(() =>
    modules().filter((m) => matches(m.id, m.label))
  );
  const examples = createMemo(() =>
    EXAMPLE_BLOCKS.filter((b) => matches(b.id, b.label[lang()]))
  );
  const count = () =>
    tab() === 'modules' ? visible().length : examples().length;
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        class="db-browse"
        disabled={props.disabled}
        onClick={show}
      >
        <Grid class="size-4" />
        {props.editing
          ? tr('Bausteine bearbeiten', 'Edit blocks')
          : tr('Alle Module', 'All modules')}
      </Button>
      <Portal>
        <dialog
          class="db-catalog"
          aria-label={tr('Macro-Module', 'Macro modules')}
          ref={dialog}
          onClose={() => setActive(false)}
        >
          <div class="db-catalog-top">
            <div class="db-line">
              <h2>{tr('Bausteine auswählen', 'Select blocks')}</h2>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={tr('Schließen', 'Close')}
                onClick={() => dialog.close()}
              >
                <Close class="size-4" />
              </Button>
            </div>
            <div class="db-sections">
              <For each={['modules', 'examples', 'chosen'] as const}>
                {(mode) => (
                  <button
                    type="button"
                    aria-pressed={tab() === mode}
                    onClick={() => {
                      switchTo(mode);
                      search('');
                      results.scrollTop = 0;
                    }}
                  >
                    {mode === 'modules'
                      ? tr('Macro-Module', 'Macro modules')
                      : mode === 'examples'
                        ? tr('Beispiele', 'Samples')
                        : tr('Auswahl', 'Selection')}
                    <span>
                      {mode === 'modules'
                        ? modules().length
                        : mode === 'examples'
                          ? EXAMPLE_BLOCKS.length
                          : staged().length}
                    </span>
                  </button>
                )}
              </For>
            </div>
            <Show
              when={tab() !== 'chosen'}
              fallback={
                <p>
                  {tr(
                    'Mit den Pfeilen änderst du die Reihenfolge.',
                    'Use the arrows to change the order.'
                  )}
                </p>
              }
            >
              <label class="db-search">
                <Search />
                <input
                  ref={input}
                  value={query()}
                  onInput={(e) => {
                    search(e.currentTarget.value);
                    results.scrollTop = 0;
                  }}
                  type="search"
                  aria-label={tr('Suchen', 'Search')}
                  placeholder={
                    tab() === 'modules'
                      ? tr(
                          'Modul suchen, z. B. CRM oder E-Mail',
                          'Find modules, e.g. CRM or email'
                        )
                      : tr('Beispiel suchen', 'Search samples')
                  }
                />
              </label>
              <Show
                when={
                  tab() === 'modules' &&
                  !preview.loading &&
                  !preview() &&
                  ids().length
                }
              >
                <p role="alert">
                  {tr(
                    'Kennzahlen derzeit nicht verfügbar. Öffne das Modul direkt.',
                    'Metrics unavailable. Open the source instead.'
                  )}
                </p>
              </Show>
              <p>
                {tab() === 'modules'
                  ? tr(
                      'Wähle Kennzahlen mit + aus. Der Pfeil öffnet das Modul.',
                      'Use + to add a metric. The arrow opens the module.'
                    )
                  : tr(
                      'Feste Beispieldaten aus der Demo.',
                      'Fixed demo scenarios.'
                    )}
              </p>
            </Show>
          </div>
          <div class="db-results" ref={results}>
            <Show when={tab() === 'modules'}>
              <For each={visible()}>
                {(m) => {
                  const block = moduleBlock(m.id);
                  const picked = () => staged().includes(m.id);
                  const selectable = () =>
                    !!block &&
                    m.available &&
                    !!metric(m.id) &&
                    metric(m.id)?.value !== '–';
                  const open = () => {
                    if (!m.available) return;
                    dialog.close();
                    props.beforeOpenModule?.();
                    m.open();
                  };
                  return (
                    <div
                      class="db-option"
                      data-module={m.id}
                      data-selected={picked() ? 'yes' : 'no'}
                    >
                      <button
                        type="button"
                        class="db-select"
                        disabled={!m.available || (!!block && preview.loading)}
                        aria-pressed={selectable() ? picked() : undefined}
                        aria-label={
                          (selectable()
                            ? tr('Baustein · ', 'Block · ')
                            : tr('Bereich · ', 'View · ')) + m.label
                        }
                        onClick={() => (selectable() ? choose(m.id) : open())}
                      >
                        <span class="db-glyph">
                          <m.icon />
                        </span>
                        <span class="db-caption">
                          <strong>{m.label}</strong>
                          <small>
                            {block
                              ? metric(m.id)?.note || block.label[lang()]
                              : description(m.id)}
                          </small>
                        </span>
                        <Show
                          when={selectable()}
                          fallback={
                            <span class="db-tag">
                              {m.available
                                ? block && preview.loading
                                  ? '…'
                                  : tr('Nur öffnen', 'Open only')
                                : tr('Inaktiv', 'Disabled')}
                            </span>
                          }
                        >
                          <span class="db-stat">{metric(m.id)?.value}</span>
                          <span class="db-mark">
                            <Show when={picked()} fallback={<Plus />}>
                              <Check />
                            </Show>
                          </span>
                        </Show>
                      </button>
                      <button
                        type="button"
                        class="db-launch"
                        disabled={!m.available}
                        title={m.label + tr(' öffnen', ' · Open')}
                        aria-label={tr('Öffnen · ', 'Open · ') + m.label}
                        onClick={open}
                      >
                        <ArrowOut />
                      </button>
                    </div>
                  );
                }}
              </For>
            </Show>
            <Show when={tab() === 'examples'}>
              <For each={examples()}>
                {(b) => (
                  <div
                    class="db-option"
                    data-selected={staged().includes(b.id) ? 'yes' : 'no'}
                  >
                    <button
                      type="button"
                      class="db-select"
                      aria-pressed={staged().includes(b.id)}
                      onClick={() => choose(b.id)}
                    >
                      <span class="db-glyph">
                        <Chart />
                      </span>
                      <span class="db-caption">
                        <strong>{b.label[lang()]}</strong>
                        <small>{description(b.id)}</small>
                      </span>
                      <span class="db-mark">
                        <Show
                          when={staged().includes(b.id)}
                          fallback={<Plus />}
                        >
                          <Check />
                        </Show>
                      </span>
                    </button>
                  </div>
                )}
              </For>
            </Show>
            <Show when={tab() === 'chosen'}>
              <ChosenBlocks ids={staged()} change={setStaged} />
              <Show when={!staged().length}>
                <p class="db-nothing">
                  {tr(
                    'Wähle zuerst ein Modul oder Beispiel.',
                    'Select a module or sample to start.'
                  )}
                </p>
              </Show>
            </Show>
            <Show when={tab() !== 'chosen' && !count()}>
              <div class="db-nothing">
                {tr('Keine Treffer.', 'No matches.')}{' '}
                <button type="button" onClick={() => search('')}>
                  {tr('Suche löschen', 'Clear search')}
                </button>
              </div>
            </Show>
          </div>
          <div class="db-catalog-foot">
            <span>
              {staged().length} {tr('ausgewählt', 'selected')}
            </span>
            <Button size="sm" variant="ghost" onClick={() => dialog.close()}>
              {tr('Abbrechen', 'Cancel')}
            </Button>
            <button
              type="button"
              class="db-apply"
              disabled={!staged().length || busy()}
              onClick={apply}
            >
              {props.editing
                ? tr('Neue Version speichern', 'Save new version')
                : tr('Übernehmen', 'Apply')}
            </button>
          </div>
        </dialog>
      </Portal>
    </>
  );
}

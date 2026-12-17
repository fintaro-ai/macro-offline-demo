import { interfaceLanguage } from '@app/lib/i18n';
import { useUserId } from '@core/context/user';
import Down from '@icon/system/regular/arrow-down.svg';
import Up from '@icon/system/regular/arrow-up.svg';
import ArrowOut from '@icon/system/regular/arrow-up-right.svg';
import Chart from '@icon/system/regular/chart-bar.svg';
import Check from '@icon/system/regular/check.svg';
import Plus from '@icon/system/regular/plus.svg';
import Grid from '@icon/system/regular/squares-four.svg';
import Close from '@icon/system/regular/x.svg';
import { Button, Input, Tabs } from '@ui';
import { createMemo, createResource, createSignal, For, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import {
  DASHBOARD_BLOCKS,
  EXAMPLE_BLOCKS,
  type ModuleMetric,
  metricUnit,
  moduleBlock,
} from '../handlers/documents-editors/generate/artifacts/dashboard-catalog';
import { DEMO_ORIGIN } from '../mode';
import { handleDemoRequest } from '../runtime/router';
import { type DashboardModule, useDashboardModules } from './modules';

const lang = () => (interfaceLanguage() === 'de' ? 'de' : 'en');
const tr = (de: string, en: string) => (lang() === 'de' ? de : en);
const label = (id: string) =>
  DASHBOARD_BLOCKS.find((b) => b.id === id)?.label[lang()] ?? id;
const descriptions: Record<string, [string, string]> = {
  home: ['Ihre Startseite mit Widgets', 'Home and widgets'],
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
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={!index()}
              aria-label={label(id) + tr(' nach oben', ' up')}
              onClick={() => shift(index(), -1)}
            >
              <Up class="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={index() === props.ids.length - 1}
              aria-label={label(id) + tr(' nach unten', ' down')}
              onClick={() => shift(index(), 1)}
            >
              <Down class="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={label(id) + tr(' entfernen', ' remove')}
              onClick={() =>
                props.change(props.ids.filter((other) => other !== id))
              }
            >
              <Close class="size-4" />
            </Button>
          </div>
        )}
      </For>
    </div>
  );
}

/** The only control in the catalog that leaves the builder. */
function OpenModule(props: { module: DashboardModule; open: () => void }) {
  return (
    <Button
      variant="ghost"
      size="icon-md"
      class="db-launch"
      disabled={!props.module.available}
      tooltip={{ content: tr('Öffnen', 'Open') }}
      aria-label={tr('Öffnen · ', 'Open · ') + props.module.label}
      onClick={() => props.open()}
    >
      <ArrowOut class="size-4" />
    </Button>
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
  // Modules without a block can only be opened as a page; they sit in a
  // folded section so a row click never leaves the builder by surprise.
  const blockModules = () => visible().filter((m) => moduleBlock(m.id));
  const pageModules = () => visible().filter((m) => !moduleBlock(m.id));
  const examples = createMemo(() =>
    EXAMPLE_BLOCKS.filter((b) => matches(b.id, b.label[lang()]))
  );
  function open(m: DashboardModule) {
    if (!m.available) return;
    dialog.close();
    props.beforeOpenModule?.();
    m.open();
  }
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
          class="db-catalog elevated-surface"
          aria-label={tr('Bausteine auswählen', 'Select blocks')}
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
            <Tabs
              aria-label={tr('Bereiche', 'Sections')}
              class="self-start"
              options={[
                {
                  value: 'modules',
                  label: tr('Module', 'Modules'),
                  count: modules().length,
                },
                {
                  value: 'examples',
                  label: tr('Beispiele', 'Samples'),
                  count: EXAMPLE_BLOCKS.length,
                },
                {
                  value: 'chosen',
                  label: tr('Auswahl', 'Selection'),
                  count: staged().length,
                },
              ]}
              value={tab()}
              onChange={(mode) => {
                switchTo(mode);
                search('');
                results.scrollTop = 0;
              }}
            />
            <Show
              when={tab() !== 'chosen'}
              fallback={
                <p>
                  {tr(
                    'Mit den Pfeilen ändern Sie die Reihenfolge.',
                    'Use the arrows to change the order.'
                  )}
                </p>
              }
            >
              <Input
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
                    'Kennzahlen derzeit nicht verfügbar. Öffnen Sie das Modul direkt.',
                    'Metrics unavailable. Open the source instead.'
                  )}
                </p>
              </Show>
              <p>
                {tab() === 'modules'
                  ? tr(
                      'Wählen Sie Kennzahlen mit + aus. Der Pfeil öffnet das Modul.',
                      'Use + to add a metric. The arrow opens the module.'
                    )
                  : tr('Feste Beispieldaten.', 'Fixed sample data.')}
              </p>
            </Show>
          </div>
          <div class="db-results" ref={results}>
            <Show when={tab() === 'modules'}>
              <For each={blockModules()}>
                {(m) => {
                  const block = moduleBlock(m.id);
                  const picked = () => staged().includes(m.id);
                  const value = () => metric(m.id)?.value;
                  const selectable = () =>
                    m.available && !!value() && value() !== '–';
                  return (
                    <div
                      class="db-option"
                      data-module={m.id}
                      data-selected={picked() ? 'yes' : 'no'}
                    >
                      <button
                        type="button"
                        class="db-select"
                        disabled={!selectable()}
                        aria-pressed={selectable() ? picked() : undefined}
                        aria-label={
                          tr('Baustein · ', 'Block · ') + block?.label[lang()]
                        }
                        onClick={() => choose(m.id)}
                      >
                        <span class="db-glyph">
                          <m.icon />
                        </span>
                        <span class="db-caption">
                          <strong>{block?.label[lang()]}</strong>
                          <small>{m.label}</small>
                        </span>
                        <Show
                          when={selectable()}
                          fallback={
                            <span class="db-tag" title={metric(m.id)?.note}>
                              {!m.available
                                ? tr('Inaktiv', 'Disabled')
                                : preview.loading
                                  ? '…'
                                  : tr('Nicht verfügbar', 'Unavailable')}
                            </span>
                          }
                        >
                          <span class="db-stat" title={metric(m.id)?.note}>
                            {value()}{' '}
                            <small>
                              {metricUnit(m.id, value() ?? '', lang())}
                            </small>
                          </span>
                          <span class="db-mark">
                            <Show when={picked()} fallback={<Plus />}>
                              <Check />
                            </Show>
                          </span>
                        </Show>
                      </button>
                      <OpenModule module={m} open={() => open(m)} />
                    </div>
                  );
                }}
              </For>
              <Show when={pageModules().length}>
                <details class="db-pages" open={!!query()}>
                  <summary>
                    {tr('Nur als Seite verfügbar', 'Available as page only')} ·{' '}
                    {pageModules().length}
                  </summary>
                  <For each={pageModules()}>
                    {(m) => (
                      <div class="db-option" data-module={m.id}>
                        <div class="db-select">
                          <span class="db-glyph">
                            <m.icon />
                          </span>
                          <span class="db-caption">
                            <strong>{m.label}</strong>
                            <small>
                              {m.available
                                ? description(m.id)
                                : tr('Inaktiv', 'Disabled')}
                            </small>
                          </span>
                        </div>
                        <OpenModule module={m} open={() => open(m)} />
                      </div>
                    )}
                  </For>
                </details>
              </Show>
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
                    'Wählen Sie zuerst ein Modul oder Beispiel.',
                    'Select a module or sample to start.'
                  )}
                </p>
              </Show>
            </Show>
            <Show when={tab() !== 'chosen' && !count()}>
              <div class="db-nothing">
                {tr('Keine Treffer.', 'No matches.')}{' '}
                <Button variant="ghost" size="sm" onClick={() => search('')}>
                  {tr('Suche löschen', 'Clear search')}
                </Button>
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
            <Button
              variant="primary"
              size="sm"
              disabled={!staged().length || busy()}
              onClick={apply}
            >
              {props.editing
                ? tr('Neue Version speichern', 'Save new version')
                : tr('Übernehmen', 'Apply')}
            </Button>
          </div>
        </dialog>
      </Portal>
    </>
  );
}

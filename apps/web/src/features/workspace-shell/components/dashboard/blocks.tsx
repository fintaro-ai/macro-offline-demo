/**
 * The dashboard's building blocks (the original's `bibliothek.tsx`). A
 * program may build a dashboard only from these, so every self-built
 * dashboard keeps the workspace's look. Each block reads its fields from
 * `props.p`, the evaluated arguments of its statement; tool data is not
 * translated.
 */
import { formatLocale, t } from '@app/lib/i18n';
import { cn } from '@ui/utils/classname';
import type { JSX } from 'solid-js';
import { For, Index, Show } from 'solid-js';
import { match, P } from 'ts-pattern';
import { tr } from './tr';

export type BlockProps = Record<string, unknown>;

type Zahl = number | string | null | undefined;

export function text(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

export function optionalText(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

export function list<T = unknown>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function numbers(value: unknown): number[] {
  return list(value).map(Number);
}

function row(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

/** A number with its unit: large euro sums in millions or thousands. */
export function zahl(v: Zahl, einheit?: string): string {
  if (v === null || v === undefined || v === '') return '–';
  if (typeof v === 'string') {
    return einheit && !v.includes(einheit) ? `${v} ${einheit}` : v;
  }
  const format = (n: number) =>
    n.toLocaleString(formatLocale(), { maximumFractionDigits: 1 });
  if (einheit === '€' && Math.abs(v) >= 1_000_000) {
    return t('workspaceDashboard.euroMillions', {
      value: format(v / 1_000_000),
    });
  }
  if (einheit === '€' && Math.abs(v) >= 10_000) {
    return t('workspaceDashboard.euroThousands', {
      value: Math.round(v / 1000).toLocaleString(formatLocale()),
    });
  }
  return einheit ? `${format(v)} ${einheit}` : format(v);
}

/** Width by the area's width (container), not the screen's. */
function spanClass(breite: string) {
  return match(breite)
    .with('s', () => '@lg:col-span-6 @4xl:col-span-3')
    .with('m', () => '@lg:col-span-6 @4xl:col-span-4')
    .with('l', () => '@lg:col-span-12 @3xl:col-span-6')
    .otherwise(() => '@lg:col-span-12');
}

export function Kachel(props: {
  titel: string;
  breite?: string;
  standard: string;
  aktion?: JSX.Element;
  children: JSX.Element;
}) {
  return (
    <section
      class={cn(
        'ws-card ws-fade-up col-span-12 flex min-w-0 flex-col p-5',
        spanClass(props.breite || props.standard)
      )}
    >
      <div class="mb-3 flex items-start justify-between gap-2">
        <h3 class="text-sm font-medium text-ws-muted">{props.titel}</h3>
        {props.aktion}
      </div>
      {props.children}
    </section>
  );
}

/** The page an internal link of the original opens here. */
const ZIEL_SEITEN: Record<string, string> = {
  '/app': 'dashboard',
  '/app/chat': 'communication',
  '/app/wissen': 'brain',
  '/app/freigaben': 'brain-approvals',
  '/app/sandbox': 'sandbox',
  '/app/lage': 'cockpit',
  '/app/manufaktur': 'workshop',
  '/app/lieferscheine': 'delivery-notes',
  '/it': 'overview',
  '/it/ceo': 'ceo',
  '/it/organigramm': 'team',
  '/it/freigaben': 'approvals',
  '/it/rechte': 'rights',
  '/it/bestellung': 'order',
  '/einrichtung': 'setup',
};

/** Only internal pages as links, never another address from a program. */
export function ZielLink(props: {
  ziel?: string;
  onOpen: (page: string) => void;
}) {
  const seite = () => (props.ziel ? ZIEL_SEITEN[props.ziel] : undefined);
  return (
    <Show when={seite()}>
      {(page) => (
        <button
          type="button"
          class="shrink-0 text-xs font-medium text-ws-accent-readable hover:underline"
          onClick={() => props.onOpen(page())}
        >
          {t('workspaceDashboard.open')}
        </button>
      )}
    </Show>
  );
}

export type StatusArt = 'ok' | 'warn' | 'achtung' | 'info' | 'muted';

/** How a status word reads: yellow and medium are a caution, not news. */
export function statusArt(text: string): StatusArt {
  if (/erledigt|ok|gruen|grün|fertig|abschluss|niedrig/i.test(text)) {
    return 'ok';
  }
  if (/verz|hoch|rot|widerspruch|blockiert|überfällig|kritisch/i.test(text)) {
    return 'warn';
  }
  if (/mittel|gelb/i.test(text)) return 'achtung';
  if (/arbeit|laeuft|läuft|verhandlung|korrektur/i.test(text)) return 'info';
  return 'muted';
}

/** An amber that stays readable on the light and the dark ground. */
const ACHTUNG = '#ca8a04';

const ACHTUNG_PILL: JSX.CSSProperties = {
  background: `color-mix(in srgb, ${ACHTUNG} 16%, transparent)`,
  color: `color-mix(in srgb, ${ACHTUNG} 72%, var(--ws-ink))`,
  'box-shadow': `inset 0 0 0 1px color-mix(in srgb, ${ACHTUNG} 30%, transparent)`,
};

export function Status(props: { text?: unknown; art?: StatusArt }) {
  const value = () => text(props.text);
  const art = () => props.art ?? statusArt(value());
  return (
    <Show when={value()}>
      <span
        class={cn(
          'ws-pill shrink-0',
          art() !== 'achtung' && `ws-pill-${art()}`
        )}
        style={art() === 'achtung' ? ACHTUNG_PILL : undefined}
      >
        {value()}
      </span>
    </Show>
  );
}

/**
 * A project's traffic light (`gruen`, `gelb`, `rot`) as a word and its look:
 * the colour's name alone says nothing about the project.
 */
export function ampelStatus(
  ampel: string
): { wort: string; art: StatusArt } | undefined {
  if (/rot/i.test(ampel)) {
    return { wort: tr('Kritisch', 'Critical'), art: 'warn' };
  }
  if (/gelb/i.test(ampel)) {
    return { wort: tr('Achtung', 'Attention'), art: 'achtung' };
  }
  if (/gruen|grün/i.test(ampel)) {
    return { wort: tr('Im Plan', 'On track'), art: 'ok' };
  }
  return undefined;
}

// ---------- Blocks ----------

export function DashboardHeader(props: { titel: string; untertitel?: string }) {
  return (
    <div class="mb-5">
      <h2 class="text-[2rem] font-semibold leading-tight tracking-[-0.045em] md:text-[2.6rem]">
        {props.titel}
      </h2>
      <Show when={props.untertitel}>
        <p class="mt-1 text-[15px] text-ws-muted">{props.untertitel}</p>
      </Show>
    </div>
  );
}

export function Kennzahl(props: {
  p: BlockProps;
  onOpen: (page: string) => void;
}) {
  const trend = () => text(props.p.trend);
  return (
    <Kachel
      titel={text(props.p.titel)}
      breite={optionalText(props.p.breite)}
      standard="s"
      aktion={
        <ZielLink ziel={optionalText(props.p.ziel)} onOpen={props.onOpen} />
      }
    >
      <div class="flex items-baseline gap-2">
        <span class="text-[1.9rem] font-semibold leading-none tracking-tight">
          {zahl(props.p.wert as Zahl, optionalText(props.p.einheit))}
        </span>
        <Show when={trend()}>
          <span
            class={cn(
              'text-sm',
              trend() === 'auf'
                ? 'text-ws-ok'
                : trend() === 'ab'
                  ? 'text-ws-warn'
                  : 'text-ws-muted'
            )}
          >
            {trend() === 'auf' ? '▲' : trend() === 'ab' ? '▼' : '▬'}
          </span>
        </Show>
      </div>
      <Show when={optionalText(props.p.hinweis)}>
        <p class="mt-2 text-xs text-ws-muted">{text(props.p.hinweis)}</p>
      </Show>
    </Kachel>
  );
}

const W = 520;
const H = 170;
const PAD = 8;

function LinienSvg(props: {
  labels: string[];
  werte: number[];
  vergleich?: number[];
}) {
  const geometry = () => {
    const alle = [...props.werte, ...(props.vergleich ?? [])].filter(
      (v) => typeof v === 'number' && !Number.isNaN(v)
    );
    const max = Math.max(1, ...alle) * 1.1;
    const min = Math.min(0, ...alle);
    const x = (i: number) =>
      PAD + (i * (W - 2 * PAD)) / Math.max(1, props.labels.length - 1);
    const y = (v: number) =>
      H - PAD - ((v - min) / (max - min)) * (H - 2 * PAD);
    const pfad = (arr: number[]) =>
      arr
        .map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)
        .join(' ');
    return { x, y, pfad };
  };
  return (
    <Show
      when={props.werte.length}
      fallback={
        <div class="flex h-40 items-center justify-center text-xs text-ws-muted">
          {t('workspaceDashboard.loadingData')}
        </div>
      }
    >
      <svg
        viewBox={`0 0 ${W} ${H + 18}`}
        class="w-full"
        role="img"
        aria-label={t('workspaceDashboard.lineChart')}
      >
        <For each={[0.25, 0.5, 0.75]}>
          {(f) => (
            <line
              x1={PAD}
              x2={W - PAD}
              y1={PAD + f * (H - 2 * PAD)}
              y2={PAD + f * (H - 2 * PAD)}
              stroke="var(--ws-line)"
              stroke-width="1"
            />
          )}
        </For>
        <Show when={props.vergleich}>
          {(vergleich) => (
            <path
              d={geometry().pfad(vergleich())}
              fill="none"
              stroke="var(--ws-muted)"
              stroke-width="1.5"
              stroke-dasharray="4 4"
            />
          )}
        </Show>
        <path
          d={`${geometry().pfad(props.werte)} L${geometry().x(props.werte.length - 1)} ${H - PAD} L${geometry().x(0)} ${H - PAD} Z`}
          fill="var(--ws-accent)"
          opacity="0.1"
        />
        <path
          d={geometry().pfad(props.werte)}
          fill="none"
          stroke="var(--ws-accent)"
          stroke-width="2.5"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <Index each={props.werte}>
          {(v, i) => (
            <circle
              cx={geometry().x(i)}
              cy={geometry().y(v())}
              r={i === props.werte.length - 1 ? 4 : 2.5}
              fill="var(--ws-card)"
              stroke="var(--ws-accent)"
              stroke-width="2"
            />
          )}
        </Index>
        <Index each={props.labels}>
          {(l, i) => (
            <text
              x={geometry().x(i)}
              y={H + 14}
              text-anchor="middle"
              font-size="10"
              fill="var(--ws-muted)"
            >
              {l()}
            </text>
          )}
        </Index>
      </svg>
    </Show>
  );
}

export function Linie(props: { p: BlockProps }) {
  const vergleich = () =>
    Array.isArray(props.p.vergleich) ? numbers(props.p.vergleich) : undefined;
  return (
    <Kachel
      titel={text(props.p.titel)}
      breite={optionalText(props.p.breite)}
      standard="l"
      aktion={
        <Show
          when={vergleich()}
          fallback={
            <Show when={optionalText(props.p.einheit)}>
              <span class="text-[11px] text-ws-muted">
                {text(props.p.einheit)}
              </span>
            </Show>
          }
        >
          <span class="flex gap-3 text-[11px] text-ws-muted">
            <span class="flex items-center gap-1">
              <i class="h-0.5 w-3 bg-ws-accent" />{' '}
              {t('workspaceDashboard.actual')}
            </span>
            <span class="flex items-center gap-1">
              <i class="h-0.5 w-3 border-t border-dashed border-ws-muted" />{' '}
              {optionalText(props.p.vergleichName) ??
                t('workspaceDashboard.comparison')}
            </span>
          </span>
        </Show>
      }
    >
      <LinienSvg
        labels={list(props.p.beschriftungen).map(text)}
        werte={numbers(props.p.werte)}
        vergleich={vergleich()}
      />
    </Kachel>
  );
}

export function Balken(props: { p: BlockProps }) {
  const werte = () => numbers(props.p.werte);
  const max = () => Math.max(1, ...werte());
  return (
    <Kachel
      titel={text(props.p.titel)}
      breite={optionalText(props.p.breite)}
      standard="l"
    >
      <ul class="space-y-2.5">
        <Index each={list(props.p.beschriftungen)}>
          {(l, i) => (
            <li class="text-sm">
              <div class="mb-1 flex justify-between gap-2">
                <span class="truncate">{text(l())}</span>
                <span class="shrink-0 font-medium">
                  {zahl(werte()[i], optionalText(props.p.einheit))}
                </span>
              </div>
              <div class="h-2 overflow-hidden rounded-full bg-ws-line">
                <div
                  class="h-full rounded-full bg-ws-accent"
                  style={{ width: `${((werte()[i] ?? 0) / max()) * 100}%` }}
                />
              </div>
            </li>
          )}
        </Index>
      </ul>
    </Kachel>
  );
}

const RING_FARBEN = [
  'var(--ws-accent)',
  'var(--ws-slate)',
  'var(--ws-info)',
  'var(--ws-ok)',
  'var(--ws-warn)',
  'var(--ws-muted)',
];
const RING_R = 52;
const RING_U = 2 * Math.PI * RING_R;

export function Ring(props: { p: BlockProps }) {
  const werte = () => numbers(props.p.werte);
  const summe = () => werte().reduce((a, b) => a + b, 0) || 1;
  const segmente = () => {
    let acc = 0;
    return werte().map((v) => {
      const len = (v / summe()) * RING_U;
      const offset = acc;
      acc += len;
      return { len, offset };
    });
  };
  const farbe = (i: number) => RING_FARBEN[i % RING_FARBEN.length];
  return (
    <Kachel
      titel={text(props.p.titel)}
      breite={optionalText(props.p.breite)}
      standard="m"
    >
      <div class="flex items-center gap-5">
        <svg
          viewBox="0 0 140 140"
          class="size-32 shrink-0 -rotate-90"
          role="img"
          aria-label={t('workspaceDashboard.ringChart')}
        >
          <Index each={segmente()}>
            {(s, i) => (
              <circle
                cx="70"
                cy="70"
                r={RING_R}
                fill="none"
                stroke={farbe(i)}
                stroke-width="18"
                stroke-dasharray={`${s().len} ${RING_U - s().len}`}
                stroke-dashoffset={-s().offset}
              />
            )}
          </Index>
        </svg>
        <ul class="min-w-0 space-y-1.5 text-sm">
          <Index each={list(props.p.beschriftungen)}>
            {(l, i) => (
              <li class="flex items-center gap-2">
                <i
                  class="size-2.5 shrink-0 rounded-sm"
                  style={{ background: farbe(i) }}
                />
                <span class="truncate">{text(l())}</span>
                <span class="ml-auto pl-2 text-ws-muted">
                  {Math.round(((werte()[i] ?? 0) / summe()) * 100)} %
                </span>
              </li>
            )}
          </Index>
        </ul>
      </div>
    </Kachel>
  );
}

const STATUS_FELD = /stand|status|phase|stufe|ampel|art/i;

export function Tabelle(props: {
  p: BlockProps;
  onOpen: (page: string) => void;
}) {
  const felder = () => list(props.p.felder).map(text);
  const kopf = () =>
    Array.isArray(props.p.kopf) ? list(props.p.kopf).map(text) : felder();
  const einheit = (j: number) => optionalText(list(props.p.einheiten)[j]);
  return (
    <Kachel
      titel={text(props.p.titel)}
      breite={optionalText(props.p.breite)}
      standard="xl"
      aktion={
        <ZielLink ziel={optionalText(props.p.ziel)} onOpen={props.onOpen} />
      }
    >
      <div class="-mx-1 overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-xs text-ws-muted">
              <For each={kopf()}>
                {(k) => <th class="px-1 pb-2 font-medium">{k}</th>}
              </For>
            </tr>
          </thead>
          <tbody>
            <Index each={list(props.p.daten)}>
              {(z) => (
                <tr class="border-t border-ws-line">
                  <Index each={felder()}>
                    {(f, j) => {
                      const v = () => row(z())[f()];
                      return (
                        <td class="px-1 py-2">
                          {match(v())
                            .with(P.number, (n) => zahl(n, einheit(j)))
                            .otherwise((other) =>
                              STATUS_FELD.test(f()) ? (
                                <Status text={other} />
                              ) : (
                                text(other)
                              )
                            )}
                        </td>
                      );
                    }}
                  </Index>
                </tr>
              )}
            </Index>
          </tbody>
        </table>
      </div>
    </Kachel>
  );
}

export function Liste(props: { p: BlockProps }) {
  const field = (d: unknown, name: unknown) =>
    typeof name === 'string' ? text(row(d)[name]) : '';
  return (
    <Kachel
      titel={text(props.p.titel)}
      breite={optionalText(props.p.breite)}
      standard="l"
    >
      <ul class="divide-y divide-ws-line">
        <Show when={list(props.p.daten).length === 0}>
          <li class="py-2 text-sm text-ws-muted">
            {t('workspaceDashboard.nothingHere')}
          </li>
        </Show>
        <Index each={list(props.p.daten)}>
          {(d) => (
            <li class="flex items-center gap-3 py-2.5 text-sm">
              <Show when={optionalText(props.p.vorneFeld)}>
                <span class="w-12 shrink-0 font-mono text-xs text-ws-muted">
                  {field(d(), props.p.vorneFeld)}
                </span>
              </Show>
              <span class="min-w-0 flex-1">
                <span class="block truncate">
                  {field(d(), props.p.titelFeld)}
                </span>
                <Show when={optionalText(props.p.infoFeld)}>
                  <span class="block truncate text-xs text-ws-muted">
                    {field(d(), props.p.infoFeld)}
                  </span>
                </Show>
              </span>
              <Show when={optionalText(props.p.statusFeld)}>
                <Status text={field(d(), props.p.statusFeld)} />
              </Show>
            </li>
          )}
        </Index>
      </ul>
    </Kachel>
  );
}

export function Fortschritt(props: { p: BlockProps }) {
  const w = () => Math.max(0, Math.min(100, Number(props.p.wert || 0)));
  const ampel = () => text(props.p.ampel);
  const lage = () => ampelStatus(ampel());
  return (
    <Kachel
      titel={text(props.p.titel)}
      breite={optionalText(props.p.breite)}
      standard="m"
      aktion={
        <Show when={ampel()}>
          <Status text={lage()?.wort ?? ampel()} art={lage()?.art} />
        </Show>
      }
    >
      <div class="text-[1.9rem] font-semibold leading-none">
        {Math.round(w())} %
      </div>
      <div class="mt-3 h-2.5 overflow-hidden rounded-full bg-ws-line">
        <div
          class={cn(
            'h-full rounded-full',
            lage()?.art === 'warn' && 'bg-ws-warn',
            lage()?.art !== 'warn' && lage()?.art !== 'achtung' && 'bg-ws-ok'
          )}
          style={{
            width: `${w()}%`,
            ...(lage()?.art === 'achtung' ? { background: ACHTUNG } : {}),
          }}
        />
      </div>
      <Show when={optionalText(props.p.text)}>
        <p class="mt-2 text-xs text-ws-muted">{text(props.p.text)}</p>
      </Show>
    </Kachel>
  );
}

export function Zeitleiste(props: { p: BlockProps }) {
  const field = (d: unknown, name: unknown) =>
    typeof name === 'string' ? text(row(d)[name]) : '';
  return (
    <Kachel
      titel={text(props.p.titel)}
      breite={optionalText(props.p.breite)}
      standard="l"
    >
      <ol class="relative ml-1.5 border-l border-ws-line">
        <Index each={list(props.p.daten)}>
          {(d) => {
            const stand = () => field(d(), props.p.standFeld);
            return (
              <li class="relative pb-3 pl-4 text-sm last:pb-0">
                <span
                  class={cn(
                    'absolute -left-[5px] top-1.5 size-2.5 rounded-full border-2 border-ws-card-solid',
                    /erledigt/.test(stand())
                      ? 'bg-ws-ok'
                      : /verz/.test(stand())
                        ? 'bg-ws-warn'
                        : 'bg-ws-line'
                  )}
                />
                <div class="flex items-center justify-between gap-2">
                  <span
                    class={cn(
                      /erledigt/.test(stand()) && 'text-ws-muted line-through'
                    )}
                  >
                    {field(d(), props.p.titelFeld)}
                  </span>
                  <span class="shrink-0 text-xs text-ws-muted">
                    {field(d(), props.p.datumFeld)}
                  </span>
                </div>
                <Show when={/verz/.test(stand())}>
                  <span class="text-xs text-ws-warn">
                    {t('workspaceDashboard.delayed')}
                  </span>
                </Show>
              </li>
            );
          }}
        </Index>
      </ol>
    </Kachel>
  );
}

export function Notiz(props: { p: BlockProps }) {
  return (
    <Kachel
      titel={text(props.p.titel)}
      breite={optionalText(props.p.breite)}
      standard="m"
    >
      <p class="whitespace-pre-wrap text-sm leading-relaxed">
        {text(props.p.text)}
      </p>
    </Kachel>
  );
}

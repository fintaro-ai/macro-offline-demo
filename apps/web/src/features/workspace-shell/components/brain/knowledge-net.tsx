import { t } from '@app/lib/i18n';
import MagnifyingGlassIcon from '@icon/system/regular/magnifying-glass.svg';
import XIcon from '@icon/system/regular/x.svg';
import { useQuery } from '@tanstack/solid-query';
import { createMemo, createSignal, For, Match, Show, Switch } from 'solid-js';
import { knowledgeNetOptions } from '../../queries/brain/brain';
import type {
  BrainFilterWahl,
  KnowledgeNet as Net,
  NetEdge,
  NetNode,
} from '../../queries/brain/types';
import { NotePreview } from './note-preview';

const COLORS = [
  '#ff9f0a',
  '#5aa9ff',
  '#ff5e8a',
  '#30a46c',
  '#8a5cf6',
  '#e5484d',
  '#12a594',
];
const W = 620;
const H = 420;

type Pos = { x: number; y: number; vx: number; vy: number };

/** A simple force layout (no library), deterministic. */
function layout(nodes: NetNode[], edges: NetEdge[], w: number, h: number) {
  const pos = new Map<string, Pos>();
  nodes.forEach((k, i) => {
    const a = (i / Math.max(1, nodes.length)) * Math.PI * 2;
    pos.set(k.id, {
      x: w / 2 + Math.cos(a) * w * 0.3,
      y: h / 2 + Math.sin(a) * h * 0.3,
      vx: 0,
      vy: 0,
    });
  });
  const list = nodes.flatMap((k) => {
    const p = pos.get(k.id);
    return p ? [{ id: k.id, p }] : [];
  });
  for (let it = 0; it < 260; it++) {
    for (const a of list)
      for (const b of list) {
        if (a.id >= b.id) continue;
        const dx = a.p.x - b.p.x;
        const dy = a.p.y - b.p.y;
        const d2 = Math.max(80, dx * dx + dy * dy);
        const f = 5200 / d2;
        const d = Math.sqrt(d2);
        a.p.vx += (dx / d) * f;
        a.p.vy += (dy / d) * f;
        b.p.vx -= (dx / d) * f;
        b.p.vy -= (dy / d) * f;
      }
    for (const e of edges) {
      const p = pos.get(e.von);
      const q = pos.get(e.zu);
      if (!p || !q) continue;
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const f = (d - (e.art === 'link' ? 90 : 120)) * 0.02;
      p.vx += (dx / d) * f;
      p.vy += (dy / d) * f;
      q.vx -= (dx / d) * f;
      q.vy -= (dy / d) * f;
    }
    for (const p of pos.values()) {
      p.vx += (w / 2 - p.x) * 0.004;
      p.vy += (h / 2 - p.y) * 0.004;
      p.x = Math.max(40, Math.min(w - 40, p.x + p.vx * 0.6));
      p.y = Math.max(30, Math.min(h - 30, p.y + p.vy * 0.6));
      p.vx *= 0.6;
      p.vy *= 0.6;
    }
  }
  return pos;
}

function plain(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Net of the visible notes. Department and project come from the page; the free-text search belongs to the net. */
export function KnowledgeNet(props: {
  bereichTitel: Record<string, string>;
  projektTitel: Record<string, string>;
  filter: BrainFilterWahl;
}) {
  const net = useQuery(() => knowledgeNetOptions());
  return (
    <Switch>
      <Match when={net.isPending}>
        <div
          class="h-64 animate-pulse rounded-2xl bg-ws-glass-hi"
          aria-label={t('workspaceBrain.netLoading')}
        />
      </Match>
      <Match when={net.isError}>
        <p class="text-sm text-ws-muted">{t('workspaceBrain.netFailed')}</p>
      </Match>
      <Match when={net.isSuccess ? net.data : undefined}>
        {(data) => <NetView data={data()} {...props} />}
      </Match>
    </Switch>
  );
}

function NetView(props: {
  data: Net;
  bereichTitel: Record<string, string>;
  projektTitel: Record<string, string>;
  filter: BrainFilterWahl;
}) {
  const [gewaehlt, setGewaehlt] = createSignal<string | null>(null);
  const [hover, setHover] = createSignal<string | null>(null);
  const [vorschau, setVorschau] = createSignal<string | null>(null);
  const [suche, setSuche] = createSignal('');
  const pos = createMemo(() =>
    layout(props.data.knoten, props.data.kanten, W, H)
  );
  // A colour per department, fixed by the departments' order (stays when filtering)
  const bereiche = () => [
    ...new Set([
      ...Object.keys(props.bereichTitel),
      ...props.data.knoten.map((k) => k.bereich),
    ]),
  ];
  const farbe = (b: string) =>
    COLORS[Math.max(0, bereiche().indexOf(b)) % COLORS.length];
  const fokus = () => hover() ?? gewaehlt();
  const nachbarn = () => {
    const f = fokus();
    return new Set(
      props.data.kanten
        .filter((e) => e.von === f || e.zu === f)
        .flatMap((e) => [e.von, e.zu])
    );
  };
  const worte = () => plain(suche()).split(/\s+/).filter(Boolean);
  const sichtbar = (k: NetNode) => {
    if (props.filter.abteilung && k.bereich !== props.filter.abteilung)
      return false;
    if (
      props.filter.projekt &&
      !(k.projekte ?? []).includes(props.filter.projekt)
    )
      return false;
    const w = worte();
    if (!w.length) return true;
    const heu = plain(
      [
        k.titel,
        ...k.tags,
        props.bereichTitel[k.bereich] ?? k.bereich,
        ...(k.projekte ?? []).map((p) => props.projektTitel[p] ?? p),
      ].join(' ')
    );
    return w.every((x) => heu.includes(x));
  };
  const knotenSichtbar = () => props.data.knoten.filter(sichtbar);
  const anzahl = () => knotenSichtbar().length;
  const inNetz = () => [...new Set(knotenSichtbar().map((k) => k.bereich))];
  const knoten = (id: string) => props.data.knoten.find((k) => k.id === id);
  const sel = () => {
    const id = gewaehlt();
    return id ? knoten(id) : undefined;
  };
  const selKanten = () =>
    props.data.kanten.filter(
      (e) => e.von === gewaehlt() || e.zu === gewaehlt()
    );
  const kanten = () =>
    props.data.kanten.flatMap((e) => {
      const a = pos().get(e.von);
      const z = pos().get(e.zu);
      const kn = knoten(e.von);
      const kz = knoten(e.zu);
      if (!a || !z || !kn || !kz || !sichtbar(kn) || !sichtbar(kz)) return [];
      return [{ e, a, z }];
    });
  return (
    <div>
      <div class="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div class="relative min-w-0 flex-1 basis-56">
          <MagnifyingGlassIcon class="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-ws-muted" />
          <input
            class="ws-input !h-9 !pl-8 !pr-8 text-sm"
            value={suche()}
            onInput={(e) => setSuche(e.currentTarget.value)}
            placeholder={t('workspaceBrain.netSearchPlaceholder')}
            aria-label={t('workspaceBrain.netSearchLabel')}
          />
          <Show when={suche()}>
            <button
              type="button"
              onClick={() => setSuche('')}
              class="absolute right-2 top-1/2 -translate-y-1/2 text-ws-muted hover:text-ws-ink"
              aria-label={t('workspaceBrain.clearSearch')}
            >
              <XIcon class="size-3.5" />
            </button>
          </Show>
        </div>
        <span class="text-xs text-ws-muted" aria-live="polite">
          {anzahl() === props.data.knoten.length
            ? t('workspaceBrain.netNotes', { count: anzahl() })
            : t('workspaceBrain.netNotesOf', {
                count: props.data.knoten.length,
                shown: anzahl(),
              })}
        </span>
      </div>
      <div
        class="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ws-muted"
        aria-label={t('workspaceBrain.netLegend')}
      >
        <For each={inNetz()}>
          {(b) => (
            <span class="inline-flex items-center gap-1.5">
              <span
                class="h-2 w-2 rounded-full"
                style={{ background: farbe(b) }}
              />{' '}
              {props.bereichTitel[b] ?? b}
            </span>
          )}
        </For>
      </div>
      <div class="grid grid-cols-[minmax(0,1fr)] gap-3 @2xl:grid-cols-[1fr_260px]">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          class="w-full rounded-2xl bg-ws-glass-hi"
          role="img"
          aria-label={t('workspaceBrain.netImage')}
        >
          <For each={kanten()}>
            {(k) => {
              const an = () =>
                Boolean(fokus()) && (k.e.von === fokus() || k.e.zu === fokus());
              const mx = (k.a.x + k.z.x) / 2 + (k.z.y - k.a.y) * 0.12;
              const my = (k.a.y + k.z.y) / 2 - (k.z.x - k.a.x) * 0.12;
              return (
                <path
                  d={`M${k.a.x},${k.a.y} Q${mx},${my} ${k.z.x},${k.z.y}`}
                  fill="none"
                  stroke={an() ? 'var(--ws-accent)' : 'currentColor'}
                  stroke-opacity={an() ? 0.9 : fokus() ? 0.08 : 0.2}
                  stroke-width={an() ? 2 : 1}
                  stroke-dasharray={k.e.art === 'tag' ? '3 4' : undefined}
                />
              );
            }}
          </For>
          <Show when={anzahl() === 0}>
            <text
              x={W / 2}
              y={H / 2}
              style={{
                'text-anchor': 'middle',
                'font-size': '14px',
                fill: 'currentColor',
                opacity: 0.6,
              }}
            >
              {t('workspaceBrain.netEmpty')}
            </text>
          </Show>
          <For each={knotenSichtbar()}>
            {(k, i) => {
              const p = () => pos().get(k.id) ?? { x: 0, y: 0 };
              const grad = props.data.kanten.filter(
                (e) => e.von === k.id || e.zu === k.id
              ).length;
              const r = 6 + Math.min(8, grad * 1.6);
              const blass = () =>
                Boolean(fokus()) && fokus() !== k.id && !nachbarn().has(k.id);
              const istFokus = () => k.id === fokus();
              return (
                <g
                  transform={`translate(${p().x},${p().y})`}
                  opacity={blass() ? 0.25 : 1}
                  onMouseEnter={() => setHover(k.id)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => setGewaehlt(k.id === gewaehlt() ? null : k.id)}
                >
                  <circle
                    r={r + 7}
                    fill={farbe(k.bereich)}
                    opacity={istFokus() ? 0.25 : 0.1}
                  />
                  <circle
                    r={r}
                    fill={farbe(k.bereich)}
                    stroke="var(--ws-card-solid)"
                    stroke-width={2}
                  />
                  {/* alternately below/above the dot so neighbours don't overlap; the chosen note in full */}
                  <text
                    y={i() % 2 ? -(r + 7) : r + 15}
                    style={{
                      'text-anchor': 'middle',
                      'font-size': '13px',
                      fill: 'currentColor',
                      'font-weight': istFokus() ? 600 : 400,
                      'pointer-events': 'none',
                    }}
                  >
                    {!istFokus() && k.titel.length > 22
                      ? `${k.titel.slice(0, 21)}…`
                      : k.titel}
                  </text>
                </g>
              );
            }}
          </For>
        </svg>
        <div class="rounded-2xl bg-ws-glass-hi p-3 text-sm">
          <Show
            when={sel()}
            fallback={
              <p class="text-ws-muted">{t('workspaceBrain.netHint')}</p>
            }
          >
            {(s) => (
              <>
                <div class="ws-eyebrow !text-[10px]">
                  {props.bereichTitel[s().bereich] ?? s().bereich}
                </div>
                <div class="mt-0.5 font-semibold">{s().titel}</div>
                <Show
                  when={(s().projekte ?? []).some(
                    (pr) => props.projektTitel[pr]
                  )}
                >
                  <div class="mt-1 flex flex-wrap gap-1">
                    <For
                      each={(s().projekte ?? []).filter(
                        (pr) => props.projektTitel[pr]
                      )}
                    >
                      {(pr) => (
                        <span class="ws-pill ws-pill-info !text-[10.5px]">
                          {props.projektTitel[pr] ?? pr}
                        </span>
                      )}
                    </For>
                  </div>
                </Show>
                <div class="mt-1 flex flex-wrap gap-1">
                  <For each={s().tags}>
                    {(tag) => (
                      <span class="ws-pill ws-pill-muted !text-[10.5px]">
                        #{tag}
                      </span>
                    )}
                  </For>
                </div>
                <div class="ws-eyebrow mt-3 !text-[10px]">
                  {t('workspaceBrain.netConnections', {
                    count: selKanten().length,
                  })}
                </div>
                <ul class="mt-1 space-y-1">
                  <For each={selKanten()}>
                    {(e) => {
                      const ander = () =>
                        knoten(e.von === s().id ? e.zu : e.von);
                      return (
                        <Show when={ander()}>
                          {(a) => (
                            <li>
                              <button
                                type="button"
                                class="w-full rounded-lg px-2 py-1 text-left hover:bg-ws-glass-strong"
                                onClick={() => setGewaehlt(a().id)}
                              >
                                <span class="block text-[13px] font-medium">
                                  {a().titel}
                                </span>
                                <span class="block text-[11px] text-ws-muted">
                                  {e.art === 'link'
                                    ? t('workspaceBrain.netLinksTo')
                                    : e.grund}
                                </span>
                              </button>
                            </li>
                          )}
                        </Show>
                      );
                    }}
                  </For>
                </ul>
                <button
                  type="button"
                  class="ws-btn ws-btn-primary mt-3 w-full"
                  onClick={() => setVorschau(s().id)}
                >
                  {t('workspaceBrain.openNote')}
                </button>
              </>
            )}
          </Show>
        </div>
      </div>
      <Show when={vorschau()}>
        {(pfad) => (
          <NotePreview pfad={pfad()} onClose={() => setVorschau(null)} />
        )}
      </Show>
    </div>
  );
}

/**
 * One agent screen. Sizes in container units (cqw), so it scales with the
 * wall's tile and the large view. Demo: draws the scene (a browser or a
 * Windows window) with pointer and typing. In operation: the sandbox's live
 * view (iframe) or a screenshot renewed every two seconds.
 * The drawn apps are German demo content, like the scenes they show.
 */
import { formatLocale } from '@app/lib/i18n';
import GlobeIcon from '@icon/system/regular/globe.svg';
import LockIcon from '@icon/system/regular/lock.svg';
import MagnifyingGlassIcon from '@icon/system/regular/magnifying-glass.svg';
import { cn } from '@ui/utils/classname';
import { For, type JSX, Match, Show, Switch } from 'solid-js';
import type {
  Scene,
  SceneProgress,
  SceneStep,
  SceneView,
} from './model/sandbox';

export type MonitorSource =
  | { typ: 'demo'; szene: Scene; stand: SceneProgress }
  | { typ: 'live'; url: string }
  | { typ: 'bild'; url: string; takt: number };

export function Monitor(props: {
  source: MonitorSource;
  title: string;
  hint?: JSX.Element;
}) {
  return (
    <div
      class="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-[#1f2330] shadow-[0_8px_30px_-12px_rgba(20,24,40,.5)] [container-type:inline-size]"
      role="img"
      aria-label={props.title}
    >
      <Switch>
        <Match when={props.source.typ === 'live' && props.source}>
          {(source) => (
            <iframe
              src={source().url}
              title={props.title}
              class="absolute inset-0 h-full w-full border-0"
              sandbox="allow-scripts allow-same-origin"
            />
          )}
        </Match>
        <Match when={props.source.typ === 'bild' && props.source}>
          {(source) => (
            <img
              src={`${source().url}${source().url.includes('?') ? '&' : '?'}t=${source().takt}`}
              alt=""
              class="absolute inset-0 h-full w-full object-contain"
            />
          )}
        </Match>
        <Match when={props.source.typ === 'demo' && props.source}>
          {(source) => (
            <DemoScreen scene={source().szene} progress={source().stand} />
          )}
        </Match>
      </Switch>
      {props.hint}
    </div>
  );
}

const TRAFFIC_LIGHTS = ['#ff5f57', '#febc2e', '#28c840'];
const TASKBAR = ['#3b82f6', '#22a06b', '#f59e0b', '#64748b'];

function DemoScreen(props: { scene: Scene; progress: SceneProgress }) {
  const step = () => props.scene.schritte[props.progress.schritt]!;
  return (
    <div
      class="absolute inset-0 flex flex-col bg-[#eef0f4] text-[#1d2433]"
      style={{ 'font-size': '1.8cqw' }}
    >
      <Show
        when={props.scene.art === 'browser'}
        fallback={
          <div class="flex shrink-0 items-center justify-between bg-[#fff] px-[1.4cqw] py-[0.7cqw] text-[#3a4252]">
            <span class="font-medium">{props.scene.adresse}</span>
            <span class="flex gap-[1.6cqw] text-[#7a8292]">
              <span>—</span>
              <span>▢</span>
              <span>✕</span>
            </span>
          </div>
        }
      >
        <div class="flex shrink-0 items-center gap-[1cqw] bg-[#dfe3ea] px-[1.2cqw] py-[0.8cqw]">
          <span class="flex gap-[0.5cqw]">
            <For each={TRAFFIC_LIGHTS}>
              {(color) => (
                <span
                  class="rounded-full"
                  style={{ width: '1cqw', height: '1cqw', background: color }}
                />
              )}
            </For>
          </span>
          <span class="rounded-t-[0.6cqw] bg-[#eef0f4] px-[1.2cqw] py-[0.3cqw] font-medium">
            {props.scene.app}
          </span>
          <span class="ml-[1cqw] flex flex-1 items-center gap-[0.6cqw] rounded-full bg-[#fff] px-[1.2cqw] py-[0.35cqw] text-[#5b6476]">
            <LockIcon style={{ width: '1.2cqw', height: '1.2cqw' }} />
            {props.scene.adresse}
          </span>
        </div>
      </Show>
      <div class="relative min-h-0 flex-1 overflow-hidden p-[2cqw]">
        <ViewContent
          view={step().ansicht}
          step={step()}
          share={props.progress.anteil}
        />
        <Pointer x={step().cursor[0]} y={step().cursor[1]} />
      </div>
      <Show when={props.scene.art === 'desktop'}>
        <div class="flex shrink-0 items-center justify-center gap-[1.2cqw] bg-[#e4e7ee]/95 py-[0.6cqw]">
          <For each={TASKBAR}>
            {(color) => (
              <span
                class="rounded-[0.4cqw]"
                style={{
                  width: '2cqw',
                  height: '2cqw',
                  background: color,
                  opacity: 0.85,
                }}
              />
            )}
          </For>
          <span
            class="absolute right-[1.4cqw] text-[#5b6476]"
            style={{ 'font-size': '1.2cqw' }}
          >
            {new Intl.DateTimeFormat(formatLocale(), {
              hour: '2-digit',
              minute: '2-digit',
            }).format(new Date())}
          </span>
        </div>
      </Show>
    </div>
  );
}

function Pointer(props: { x: number; y: number }) {
  return (
    <svg
      viewBox="0 0 16 22"
      class="pointer-events-none absolute drop-shadow transition-all duration-700 ease-out"
      style={{ left: `${props.x}%`, top: `${props.y}%`, width: '1.8cqw' }}
      aria-hidden="true"
    >
      <path
        d="M1 1 L1 17 L5 13 L8 20 L11 19 L8 12 L14 12 Z"
        fill="white"
        stroke="#111"
        stroke-width="1.2"
        stroke-linejoin="round"
      />
    </svg>
  );
}

/** The part of `text` typed so far while the step types, else all of it. */
function typed(text: string, share: number, active: boolean): string {
  if (!active) return text;
  return text.slice(
    0,
    Math.max(0, Math.floor(text.length * Math.min(1, share * 1.15)))
  );
}

function Caret() {
  return (
    <span
      class="ml-[0.1cqw] inline-block w-[0.15cqw] animate-pulse bg-[#1d2433]"
      style={{ height: '1.4cqw' }}
    />
  );
}

function Card(props: { children: JSX.Element }) {
  return (
    <div class="rounded-[0.8cqw] bg-[#fff] p-[1.6cqw] shadow-sm">
      {props.children}
    </div>
  );
}

function ViewContent(props: {
  view: SceneView;
  step: SceneStep;
  share: number;
}) {
  return (
    <Switch>
      <Match when={props.view.typ === 'tabelle' && props.view}>
        {(view) => (
          <Card>
            <div class="mb-[1cqw] flex items-center justify-between">
              <b style={{ 'font-size': '1.8cqw' }}>{view().titel}</b>
              <Show when={view().filter}>
                {(filter) => (
                  <span class="rounded-full bg-[#ffe9cc] px-[1cqw] py-[0.2cqw] text-[#a55b00]">
                    Filter: {filter()}
                  </span>
                )}
              </Show>
            </div>
            <table class="w-full border-collapse text-left">
              <thead>
                <tr class="text-[#7a8292]">
                  <For each={view().spalten}>
                    {(column) => (
                      <th class="border-[#e3e6ec] border-b py-[0.5cqw] font-medium">
                        {column}
                      </th>
                    )}
                  </For>
                </tr>
              </thead>
              <tbody>
                <For each={view().zeilen}>
                  {(row, index) => (
                    <tr
                      class={cn(
                        view().markiert?.includes(index()) && 'bg-[#fff3e0]'
                      )}
                    >
                      <For each={row}>
                        {(cell) => (
                          <td class="border-[#eef0f4] border-b py-[0.6cqw] pr-[1cqw]">
                            {cell}
                          </td>
                        )}
                      </For>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </Card>
        )}
      </Match>
      <Match when={props.view.typ === 'formular' && props.view}>
        {(view) => (
          <Card>
            <b style={{ 'font-size': '1.8cqw' }}>{view().titel}</b>
            <div class="mt-[1.2cqw] space-y-[1cqw]">
              <For each={view().felder}>
                {(field, index) => {
                  const active = () =>
                    Boolean(props.step.tippen) && view().aktiv === index();
                  return (
                    <div>
                      <div class="text-[#7a8292]">{field.label}</div>
                      <div
                        class={cn(
                          'mt-[0.3cqw] min-h-[3cqw] rounded-[0.6cqw] border px-[1cqw] py-[0.6cqw]',
                          active()
                            ? 'border-[#ff9f0a] ring-[#ff9f0a]/25 ring-[0.25cqw]'
                            : 'border-[#dfe3ea]'
                        )}
                      >
                        {typed(field.wert, props.share, active())}
                        <Show when={active() && props.share < 0.9}>
                          <Caret />
                        </Show>
                      </div>
                    </div>
                  );
                }}
              </For>
            </div>
            <Show when={view().knopf}>
              {(button) => (
                <div
                  class={cn(
                    'mt-[1.4cqw] inline-block rounded-[0.6cqw] px-[1.6cqw] py-[0.6cqw] font-medium text-[#fff] transition',
                    props.share > 0.9 ? 'bg-[#ff9f0a]' : 'bg-[#1d2433]'
                  )}
                >
                  {button()}
                </div>
              )}
            </Show>
          </Card>
        )}
      </Match>
      <Match when={props.view.typ === 'mail' && props.view}>
        {(view) => (
          <Card>
            <div class="space-y-[0.5cqw] border-[#eef0f4] border-b pb-[1cqw]">
              <div>
                <span class="text-[#7a8292]">An: </span>
                {view().an}
              </div>
              <div>
                <span class="text-[#7a8292]">Betreff: </span>
                <b>{view().betreff}</b>
              </div>
            </div>
            <div class="mt-[1cqw] min-h-[14cqw] whitespace-pre-line leading-relaxed">
              {typed(view().text, props.share, Boolean(props.step.tippen))}
              <Show when={props.step.tippen && props.share < 0.9}>
                <Caret />
              </Show>
            </div>
            <div
              class={cn(
                'mt-[1cqw] inline-block rounded-[0.6cqw] px-[1.6cqw] py-[0.6cqw] font-medium text-[#fff]',
                props.step.freigabe ? 'bg-[#b0b6c2]' : 'bg-[#2563eb]'
              )}
            >
              {props.step.freigabe ? 'Senden (gesperrt)' : 'Senden'}
            </div>
          </Card>
        )}
      </Match>
      <Match when={props.view.typ === 'kalkulation' && props.view}>
        {(view) => (
          <div class="overflow-hidden rounded-[0.4cqw] border border-[#cfd5de] bg-[#fff]">
            <div class="bg-[#1e7145] px-[1cqw] py-[0.4cqw] text-[#fff]">
              {view().titel}
            </div>
            <table class="w-full border-collapse">
              <thead>
                <tr class="bg-[#f3f4f6] text-[#5b6476]">
                  <th class="w-[3cqw] border border-[#e3e6ec]" />
                  <For each={view().spalten}>
                    {(column, index) => (
                      <th class="border border-[#e3e6ec] px-[0.6cqw] py-[0.3cqw] text-left font-medium">
                        {String.fromCharCode(65 + index())} · {column}
                      </th>
                    )}
                  </For>
                </tr>
              </thead>
              <tbody>
                <For each={view().zeilen}>
                  {(row, rowIndex) => (
                    <tr>
                      <td class="border border-[#e3e6ec] bg-[#f3f4f6] text-center text-[#5b6476]">
                        {rowIndex() + 1}
                      </td>
                      <For each={row}>
                        {(cell, cellIndex) => (
                          <td
                            class={cn(
                              'border px-[0.6cqw] py-[0.4cqw]',
                              view().aktiv?.[0] === rowIndex() &&
                                view().aktiv?.[1] === cellIndex()
                                ? 'border-[#1e7145] outline outline-[#1e7145] outline-[0.2cqw]'
                                : 'border-[#e3e6ec]'
                            )}
                          >
                            {cell}
                          </td>
                        )}
                      </For>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </div>
        )}
      </Match>
      <Match when={props.view.typ === 'suche' && props.view}>
        {(view) => (
          <Card>
            <div class="flex items-center gap-[0.8cqw] rounded-full border border-[#dfe3ea] px-[1.2cqw] py-[0.6cqw]">
              <MagnifyingGlassIcon
                style={{ width: '1.5cqw', height: '1.5cqw' }}
                class="text-[#7a8292]"
              />
              {view().frage}
            </div>
            <ul class="mt-[1.2cqw] space-y-[0.8cqw]">
              <For each={view().treffer}>
                {(hit, index) => (
                  <li
                    class={cn(
                      'rounded-[0.6cqw] p-[0.8cqw]',
                      view().markiert === index() && 'bg-[#fff3e0]'
                    )}
                  >
                    <div class="font-medium text-[#1a56db]">{hit.titel}</div>
                    <div class="flex items-center gap-[0.4cqw] text-[#7a8292]">
                      <GlobeIcon
                        style={{ width: '1.1cqw', height: '1.1cqw' }}
                      />
                      {hit.quelle}
                    </div>
                  </li>
                )}
              </For>
            </ul>
          </Card>
        )}
      </Match>
    </Switch>
  );
}

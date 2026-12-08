import { For, Match, Switch } from 'solid-js';
import type { ScreenId } from '../core/nav';

/** A small drawn preview per screen (no real data, shows at once). */
export function ScreenSketch(props: { id: ScreenId }) {
  return (
    <Switch fallback={<WorkshopSketch />}>
      <Match when={props.id === 'chat'}>
        <div class="flex h-full flex-col justify-end gap-2" aria-hidden="true">
          <For
            each={
              [
                ['l', 'w-3/4'],
                ['r', 'w-1/2'],
                ['l', 'w-2/3'],
                ['r', 'w-3/5'],
              ] as const
            }
          >
            {([side, width]) => (
              <div
                class="flex items-end gap-1.5"
                classList={{ 'flex-row-reverse': side === 'r' }}
              >
                <span
                  class="h-5 w-5 shrink-0 rounded-full"
                  classList={{
                    'bg-[rgba(255,255,255,0.8)]': side === 'r',
                    'bg-[rgba(255,255,255,0.35)]': side === 'l',
                  }}
                />
                <span
                  class={`${width} rounded-2xl px-2 py-1.5`}
                  classList={{
                    'bg-[rgba(255,255,255,0.85)]': side === 'r',
                    'bg-[rgba(255,255,255,0.25)]': side === 'l',
                  }}
                >
                  <span
                    class="block h-1.5 w-4/5 rounded-full"
                    classList={{
                      'bg-[rgba(0,0,0,0.2)]': side === 'r',
                      'bg-[rgba(255,255,255,0.7)]': side === 'l',
                    }}
                  />
                </span>
              </div>
            )}
          </For>
        </div>
      </Match>
      <Match when={props.id === 'dashboard'}>
        <div class="flex h-full flex-col gap-2" aria-hidden="true">
          <div class="grid grid-cols-2 gap-2">
            <For each={['35 %', '14.750']}>
              {(value) => (
                <div class="rounded-xl bg-[rgba(255,255,255,0.2)] p-2">
                  <div class="text-sm font-semibold">{value}</div>
                  <div
                    class={`rounded-full bg-[rgba(255,255,255,0.7)] mt-1 h-1 w-2/3 !bg-[rgba(255,255,255,0.45)]`}
                  />
                </div>
              )}
            </For>
          </div>
          <svg
            viewBox="0 0 120 50"
            class="w-full flex-1"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="ws-sketch-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stop-color="#fff" stop-opacity=".75" />
                <stop offset="1" stop-color="#fff" stop-opacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0 40 C15 30 20 12 34 20 S55 42 68 24 S92 4 104 16 S116 30 120 22 L120 50 L0 50 Z"
              fill="url(#ws-sketch-fill)"
            />
            <path
              d="M0 40 C15 30 20 12 34 20 S55 42 68 24 S92 4 104 16 S116 30 120 22"
              fill="none"
              stroke="#fff"
              stroke-width="1.6"
            />
          </svg>
        </div>
      </Match>
      <Match when={props.id === 'wissen'}>
        <svg viewBox="0 0 120 80" class="h-full w-full" aria-hidden="true">
          <For
            each={[
              [60, 40, 22, 18],
              [60, 40, 98, 16],
              [60, 40, 26, 64],
              [60, 40, 96, 62],
              [60, 40, 60, 8],
              [22, 18, 60, 8],
              [96, 62, 98, 16],
            ]}
          >
            {([x1, y1, x2, y2]) => (
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#fff"
                stroke-opacity=".45"
                stroke-width="1"
              />
            )}
          </For>
          <For
            each={[
              [60, 40, 9],
              [22, 18, 5],
              [98, 16, 6],
              [26, 64, 5],
              [96, 62, 5],
              [60, 8, 4],
            ]}
          >
            {([cx, cy, r], i) => (
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="#fff"
                fill-opacity={i() ? 0.6 : 0.95}
              />
            )}
          </For>
        </svg>
      </Match>
      <Match when={props.id === 'sandbox'}>
        <div
          class="grid h-full grid-cols-3 grid-rows-2 gap-1.5"
          aria-hidden="true"
        >
          <For each={[0, 1, 2, 3, 4, 5]}>
            {(i) => (
              <div class="flex flex-col overflow-hidden rounded-md bg-[rgba(255,255,255,0.2)]">
                <div class="flex h-2 items-center gap-0.5 bg-[rgba(255,255,255,0.3)] px-1">
                  <span class="h-1 w-1 rounded-full bg-[rgba(255,255,255,0.8)]" />
                  <span class="h-1 w-1 rounded-full bg-[rgba(255,255,255,0.6)]" />
                </div>
                <div class="flex-1 p-1">
                  <span
                    class={`rounded-full bg-[rgba(255,255,255,0.7)] block h-1 w-3/4`}
                  />
                  <span
                    class={`rounded-full bg-[rgba(255,255,255,0.7)] mt-1 block h-1 w-1/2 !bg-[rgba(255,255,255,0.45)]`}
                  />
                  {i === 1 && (
                    <span class="mt-1 block h-1.5 w-1.5 animate-pulse rounded-full bg-[#fff]" />
                  )}
                </div>
              </div>
            )}
          </For>
        </div>
      </Match>
      <Match when={props.id === 'lage'}>
        <div class="flex h-full items-center gap-3" aria-hidden="true">
          <svg
            viewBox="0 0 44 44"
            class="h-[72px] w-[72px] shrink-0 -rotate-90"
          >
            <circle
              cx="22"
              cy="22"
              r="18"
              fill="none"
              stroke="#fff"
              stroke-opacity=".25"
              stroke-width="5"
            />
            <circle
              cx="22"
              cy="22"
              r="18"
              fill="none"
              stroke="#fff"
              stroke-width="5"
              stroke-dasharray="113"
              stroke-dashoffset="34"
              stroke-linecap="round"
            />
          </svg>
          <div class="min-w-0 flex-1 space-y-2">
            <For each={['w-full', 'w-4/5', 'w-3/5']}>
              {(width, i) => (
                <div class="flex items-center gap-1.5">
                  <span
                    class="h-2 w-2 shrink-0 rounded-full"
                    classList={{
                      'bg-[#fff]': i() === 0,
                      'bg-[rgba(255,255,255,0.45)]': i() !== 0,
                    }}
                  />
                  <span
                    class={`rounded-full bg-[rgba(255,255,255,0.7)] h-1.5 ${width}`}
                    classList={{ '!bg-[rgba(255,255,255,0.45)]': i() !== 0 }}
                  />
                </div>
              )}
            </For>
          </div>
        </div>
      </Match>
    </Switch>
  );
}

function WorkshopSketch() {
  return (
    <div class="flex h-full flex-col justify-center gap-2" aria-hidden="true">
      <For each={[1, 2, 3]}>
        {(step) => (
          <div class="flex items-center gap-2">
            <span
              class="grid h-6 w-6 shrink-0 place-items-center rounded-lg text-[10px] font-bold"
              classList={{
                'bg-[#fff] text-[rgba(0,0,0,0.7)]': step < 3,
                'bg-[rgba(255,255,255,0.25)]': step === 3,
              }}
            >
              {step}
            </span>
            <span class="h-5 flex-1 rounded-lg bg-[rgba(255,255,255,0.2)]" />
          </div>
        )}
      </For>
    </div>
  );
}

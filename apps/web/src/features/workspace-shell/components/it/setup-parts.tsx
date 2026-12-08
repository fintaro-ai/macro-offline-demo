/** Presentational parts of the setup wizard (onboarding 1). */
import { t } from '@app/lib/i18n';
import UsersIcon from '@icon/system/regular/users.svg';
import { cn } from '@ui/utils/classname';
import { For, type JSX, Show } from 'solid-js';
import { AgentIcon, CrownIcon } from './agent-icon';

export function StepTitle(props: {
  eyebrow: string;
  titel: string;
  text: string;
}) {
  return (
    <div>
      <div class="ws-eyebrow">{props.eyebrow}</div>
      <h1 class="mt-1 text-2xl font-semibold tracking-tight">{props.titel}</h1>
      <p class="mt-2 max-w-xl text-sm text-ws-muted">{props.text}</p>
    </div>
  );
}

export function BudgetField(props: {
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label class="flex items-center gap-2 text-sm">
      <input
        type="number"
        min={0}
        step={10}
        class="ws-input !w-20 text-right"
        value={props.value}
        onInput={(e) => props.onChange(Number(e.currentTarget.value))}
        aria-label={t('workspaceIt.budgetPerMonthLabel')}
      />
      <span class="shrink-0 whitespace-nowrap text-ws-muted">
        {t('workspaceIt.perMonthShort')}
      </span>
    </label>
  );
}

/** A labelled on/off switch over the whole row. */
export function SwitchRow(props: {
  on: boolean;
  onChange: (on: boolean) => void;
  titel: string;
  text: string;
  icon?: JSX.Element;
}) {
  return (
    <button
      type="button"
      onClick={() => props.onChange(!props.on)}
      class="flex w-full items-start gap-3 rounded-[12px] border border-ws-line p-4 text-left"
      role="switch"
      aria-checked={props.on}
    >
      <span
        class={cn(
          'mt-0.5 flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition',
          props.on ? 'bg-ws-accent' : 'bg-ws-line'
        )}
      >
        <span
          class={cn(
            'h-5 w-5 rounded-full bg-[#fff] shadow transition',
            props.on && 'translate-x-5'
          )}
        />
      </span>
      <span>
        <span class="flex items-center gap-2 font-medium">
          {props.icon} {props.titel}
        </span>
        <span class="block text-xs text-ws-muted">{props.text}</span>
      </span>
    </button>
  );
}

export function Figure(props: { label: string; value: string; sub?: string }) {
  return (
    <div class="rounded-[12px] bg-ws-bg p-4">
      <div class="text-xs text-ws-muted">{props.label}</div>
      <div class="mt-1 text-xl font-semibold">{props.value}</div>
      <Show when={props.sub}>
        <div class="mt-0.5 text-[11px] text-ws-muted">{props.sub}</div>
      </Show>
    </div>
  );
}

export function ListBox(props: { titel: string; items: string[] }) {
  return (
    <div class="rounded-[12px] border border-ws-line p-4">
      <div class="mb-1.5 font-medium">{props.titel}</div>
      <ul class="space-y-1 text-ws-muted">
        <For each={props.items}>{(item) => <li>· {item}</li>}</For>
      </ul>
    </div>
  );
}

/** The org chart the setup will create: the CEO above its agents. */
export function OrgPreview(props: {
  ceo: string;
  agents: { name: string; icon: string; budget: number }[];
}) {
  return (
    <div class="mt-6 overflow-x-auto rounded-[12px] border border-ws-line p-4">
      <div class="mx-auto flex w-fit flex-col items-center">
        <div class="flex items-center gap-2 rounded-[12px] border-2 border-ws-accent bg-ws-accent-soft px-4 py-2 font-semibold">
          <CrownIcon class="size-4" /> {props.ceo}
        </div>
        <div class="h-5 w-px bg-ws-line" />
        <div class="relative flex gap-2 pt-5">
          <Show when={props.agents.length > 1}>
            <div
              class="absolute top-0 h-px bg-ws-line"
              style={{
                left: `calc(50% / ${props.agents.length})`,
                right: `calc(50% / ${props.agents.length})`,
              }}
            />
          </Show>
          <For each={props.agents}>
            {(a) => (
              <div class="relative flex flex-col items-center">
                <div class="absolute -top-5 h-5 w-px bg-ws-line" />
                <div class="flex w-[7.5rem] flex-col items-center gap-1 rounded-[12px] border border-ws-line bg-ws-card p-3 text-center">
                  <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-ws-bg text-ws-muted">
                    <AgentIcon icon={a.icon} size={16} />
                  </span>
                  <span class="text-xs font-medium leading-tight">
                    {a.name}
                  </span>
                  <span class="text-[11px] text-ws-muted">
                    {t('workspaceIt.euroPerMonth', { amount: a.budget })}
                  </span>
                </div>
              </div>
            )}
          </For>
        </div>
      </div>
      <div class="mt-3 flex items-center justify-center gap-1.5 text-xs text-ws-muted">
        <UsersIcon class="size-[13px]" /> {t('workspaceIt.orgPreviewApprovers')}
      </div>
    </div>
  );
}

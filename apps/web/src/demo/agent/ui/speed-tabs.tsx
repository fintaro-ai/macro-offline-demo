// The live agent's speed, as the app's segmented Tabs: slow, normal, fast,
// turbo, with the multiplier beside them. The choice is remembered for this
// viewer (`../runtime/speed.ts`) and applies at once to a run in progress.
import { formatLocale, t } from '@app/lib/i18n';
import { Tabs } from '@ui';
import { AGENT_SPEED_STEPS, speedOf, speedStep } from '../runtime/speed';
import { useLiveAgent } from './context';

/** `1.5` as the viewer writes it: `1.5×` in English, `1,5×` in German. */
function multiplier(speed: number): string {
  return `${new Intl.NumberFormat(formatLocale(), { maximumFractionDigits: 2 }).format(speed)}×`;
}

export function AgentSpeedTabs() {
  const agent = useLiveAgent();
  return (
    <span
      class="flex min-w-0 items-center gap-2"
      data-demo-agent-speed={speedStep(agent.state.speed).id}
    >
      <Tabs
        aria-label={t('demo.agentSpeed')}
        options={AGENT_SPEED_STEPS.map((step) => ({
          value: step.id,
          label: t(step.labelKey),
        }))}
        value={speedStep(agent.state.speed).id}
        onChange={(id) => agent.setSpeed(speedOf(id))}
        size="sm"
      />
      <output
        data-demo-agent-speed-value
        class="shrink-0 text-xs text-ink-muted tabular-nums"
        aria-label={t('demo.agentSpeedValue', {
          value: multiplier(speedStep(agent.state.speed).speed),
        })}
      >
        {multiplier(speedStep(agent.state.speed).speed)}
      </output>
    </span>
  );
}

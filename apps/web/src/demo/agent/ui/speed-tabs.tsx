// The live agent's speed, as the app's segmented Tabs: slow, normal, fast.
// The choice is remembered for this viewer (`../runtime/speed.ts`) and
// applies at once to a run in progress.
import { t } from '@app/lib/i18n';
import { Tabs } from '@ui';
import { AGENT_SPEED_STEPS, speedOf, speedStep } from '../runtime/speed';
import { useLiveAgent } from './context';

export function AgentSpeedTabs() {
  const agent = useLiveAgent();
  return (
    <span data-demo-agent-speed={speedStep(agent.state.speed).id}>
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
    </span>
  );
}

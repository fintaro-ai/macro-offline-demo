/**
 * One span per live editing run, so a run can be found in a trace by its
 * scene and read for what it did: how many agents, which speed, how many
 * edits, how often it was paused and how it ended. The edits themselves are
 * too small and too many to span; they are counted on the run's span.
 */
import { Telemetry } from '@macro-inc/observability';
import type { RunSummary } from './session';
import type { LiveScene } from './types';

export type RunSpan = {
  end(summary: RunSummary): void;
};

export function beginRunSpan(
  scene: LiveScene,
  agents: number,
  speed: number
): RunSpan {
  const span = Telemetry.span('demo.live_edit.run');
  span.setAttr('live_edit.scene', scene.id);
  span.setAttr('live_edit.kind', scene.kind);
  span.setAttr('live_edit.agents', agents);
  span.setAttr('live_edit.parallel', scene.parallel);
  span.setAttr('live_edit.speed', speed);
  return {
    end(summary) {
      span.setAttr('live_edit.outcome', summary.outcome);
      span.setAttr('live_edit.edits', summary.edits);
      span.setAttr('live_edit.pauses', summary.pauses);
      if (summary.failure) span.setAttr('live_edit.failure', summary.failure);
      span.end();
    },
  };
}

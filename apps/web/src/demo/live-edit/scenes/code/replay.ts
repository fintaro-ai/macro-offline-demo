/**
 * Test helper for the text scenes: plays a timeline's steps through the real
 * typing cadence and the text model, with no page, and reports what the file
 * held at each preview and each panel. Not used outside tests.
 */
import {
  applyTextOp,
  createTextDoc,
  isTextOp,
} from '../../adapters/text-doc';
import { panelAfter } from '../../adapters/text-file';
import type { LivePanel } from '../../code-bridge';
import { createRng, planTyping } from '../../cadence';
import type { LiveLocale, LiveScene, PlanStep } from '../../types';
import { pickText } from '../../types';

export type Replay = {
  /** The file's text at the end. */
  text: string;
  /** The text at each `preview` op, in order. */
  previews: string[];
  /** The file's text and panel at each `panel` op, in order. */
  panels: { text: string; panel: LivePanel }[];
  /** Ops that found nothing (a goto or select whose phrase is not there). */
  misses: string[];
};

/** Plays one agent's steps of a scene as the session would, ignoring time. */
export function replayAgent(
  scene: LiveScene,
  agentId: string,
  locale: LiveLocale,
  steps: readonly PlanStep[] = scene.timelines.find(
    (each) => each.agent === agentId
  )?.steps ?? []
): Replay {
  const seed = scene.file.seed ? pickText(scene.file.seed, locale) : '';
  const doc = createTextDoc(seed);
  const result: Replay = { text: seed, previews: [], panels: [], misses: [] };
  let panel: LivePanel | undefined;
  const rng = createRng(`${scene.id}:${agentId}`);

  for (const step of steps) {
    if (step.kind === 'op') {
      const { op } = step;
      if (op.kind === 'preview') result.previews.push(doc.text);
      else if (op.kind === 'panel') {
        panel = panelAfter(panel, op, locale);
        if (panel) result.panels.push({ text: doc.text, panel });
      } else if (isTextOp(op.kind)) {
        if (!applyTextOp(doc, agentId, op, locale)) {
          result.misses.push(JSON.stringify(op));
        }
      }
    } else if (step.kind === 'type') {
      const ticks = planTyping(pickText(step.text, locale), {
        rng,
        pace: step.pace,
        slips: step.slips,
      });
      for (const tick of ticks) {
        if (tick.remove) {
          applyTextOp(
            doc,
            agentId,
            { kind: 'delete', target: step.target, count: tick.remove },
            locale
          );
        }
        if (tick.insert) {
          applyTextOp(
            doc,
            agentId,
            { kind: 'insert', target: step.target, text: tick.insert },
            locale
          );
        }
      }
    }
  }
  result.text = doc.text;
  return result;
}

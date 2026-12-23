/** Everything a show says, for recording its voice. */
import type { ScriptContext } from '../core/script';
import { buildShow, type ScriptedLine, type Show } from './define';
import { buildLesson } from './practice/lesson';

/** The show's lines, then those only its tutorial says, each once. */
export function spokenLines(
  context: ScriptContext,
  show: Show
): readonly ScriptedLine[] {
  const lines = new Map<string, ScriptedLine>();
  const tutorial = buildLesson(context, show, false)?.lines ?? [];
  for (const line of [...buildShow(context, show).lines, ...tutorial]) {
    if (!lines.has(line.id)) lines.set(line.id, line);
  }
  return [...lines.values()];
}

import type { MessagePart } from '@service-agent-fold/generated/types';
import { ExecuteCodeReceipt } from '@service-cognition/generated/tools/schemas';

// Match UUIDs accepted by Rust, including reserved versions and variants.
export const isExecutionId = (value: string) =>
  /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);

/** The program and, when the agent chose one, the requested execution ID. */
export function codeExecutionInput(part: MessagePart) {
  const input =
    part.kind === 'tool_use' && 'input' in part.detail
      ? part.detail.input
      : undefined;
  if (
    !input ||
    typeof input !== 'object' ||
    !('source' in input) ||
    typeof input.source !== 'string'
  )
    return;
  const requested =
    'execution_id' in input &&
    typeof input.execution_id === 'string' &&
    isExecutionId(input.execution_id)
      ? input.execution_id
      : undefined;
  return { executionId: requested, source: input.source };
}

/**
 * The tool's receipt, once the server has replied. Only an agent session's
 * receipt names a saved execution; the chat's user-scoped one has no ID.
 */
export function codeExecutionReceipt(part: MessagePart) {
  const detail = part.kind === 'tool_use' ? part.detail : undefined;
  const raw =
    detail?.kind === 'other'
      ? (detail.result ?? detail.output)
      : detail?.kind === 'macro'
        ? detail.output
        : undefined;
  const parsed = ExecuteCodeReceipt.safeParse(raw);
  if (!parsed.success || !('executionId' in parsed.data)) return;
  // The generated receipt schema strips the permission account the server
  // sends; keep it raw for parseExecutionPermission to validate.
  const permission =
    raw && typeof raw === 'object' && 'permission' in raw
      ? (raw as { permission?: unknown }).permission
      : undefined;
  return isExecutionId(parsed.data.executionId)
    ? { ...parsed.data, permission }
    : undefined;
}

/**
 * The saved execution's ID: the receipt's, since the server assigns one when
 * the agent omits it or its ID was taken; else the one the agent requested.
 */
export function codeExecutionId(part: MessagePart) {
  return (
    codeExecutionReceipt(part)?.executionId ??
    codeExecutionInput(part)?.executionId
  );
}

/** One row of a program's operations: a step, or the same step repeated. */
export interface ActivityRun<Step> {
  item: Step;
  count: number;
}

/**
 * A program's operations as rows: back-to-back operations with the same label
 * and outcome fold into one, so a loop over one call reads as one step with
 * its count rather than a wall of identical rows. Every view that lists or
 * counts the operations folds them this way, so their counts agree.
 */
export function activityRuns<Step extends { label: string; status: string }>(
  activity: readonly Step[]
): ActivityRun<Step>[] {
  const runs: ActivityRun<Step>[] = [];
  for (const item of activity) {
    const last = runs.at(-1);
    if (last?.item.label === item.label && last.item.status === item.status) {
      last.count += 1;
    } else {
      runs.push({ item, count: 1 });
    }
  }
  return runs;
}

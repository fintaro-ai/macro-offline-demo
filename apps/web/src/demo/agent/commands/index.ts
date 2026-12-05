/**
 * The catalogue of what the agent does on request. Each command says which
 * words select it, which parameters it takes and which scenes it plays; the
 * matcher (`core/matcher.ts`) and the optional local model choose among
 * these and nothing else. One file per group of commands; a new group adds
 * its import and its line to `COMMAND_GROUPS`.
 */
import type { AgentCommand, Choice, CommandGroup } from '../core/catalogue';
import type { ScriptContext } from '../core/script';
import { ARBEIT_COMMANDS } from './arbeit';
import { BASIC_COMMANDS } from './basics';
import { FINTARO_COMMANDS } from './fintaro';
import { KOMMUNIKATION_COMMANDS } from './kommunikation';
import { PLATTFORM_COMMANDS } from './plattform';
import { KEYBOARD_COMMANDS } from './tastatur';

export const COMMAND_GROUPS: readonly CommandGroup[] = [
  BASIC_COMMANDS,
  PLATTFORM_COMMANDS,
  FINTARO_COMMANDS,
  ARBEIT_COMMANDS,
  KOMMUNIKATION_COMMANDS,
  KEYBOARD_COMMANDS,
];

export const AGENT_COMMANDS: readonly AgentCommand[] = COMMAND_GROUPS.flatMap(
  (group) => group.commands
);

/** What the groups' own sources offer right now, by source key. */
export function groupChoices(
  context: ScriptContext
): Record<string, readonly Choice[]> {
  const choices: Record<string, readonly Choice[]> = {};
  for (const group of COMMAND_GROUPS) {
    for (const [key, source] of Object.entries(group.sources ?? {})) {
      choices[key] = source(context);
    }
  }
  return choices;
}

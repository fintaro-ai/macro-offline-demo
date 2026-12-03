import { describe, expect, it } from 'vitest';
import { AGENT_CHAPTERS } from '../scripts';
import { AGENT_COMMANDS, COMMAND_GROUPS } from './index';

/** The sources the agent fills itself (`runtime/agent.ts`). */
const BUILT_IN_SOURCES = ['areas', 'people', 'brands', 'locales', 'chapters'];

function duplicates(values: readonly string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

describe('the command catalogue', () => {
  it('names every command once', () => {
    expect(duplicates(AGENT_COMMANDS.map((command) => command.id))).toEqual([]);
  });

  it('names every source once, and none like a built-in one', () => {
    const keys = COMMAND_GROUPS.flatMap((group) =>
      Object.keys(group.sources ?? {})
    );
    expect(duplicates(keys)).toEqual([]);
    expect(keys.filter((key) => BUILT_IN_SOURCES.includes(key))).toEqual([]);
  });

  it('takes choices only from sources that exist', () => {
    const sources = [
      ...BUILT_IN_SOURCES,
      ...COMMAND_GROUPS.flatMap((group) => Object.keys(group.sources ?? {})),
    ];
    const unknown = AGENT_COMMANDS.flatMap((command) =>
      command.params.flatMap((param) =>
        param.kind === 'choice' && !sources.includes(param.source)
          ? [`${command.id}.${param.name}: ${param.source}`]
          : []
      )
    );
    expect(unknown).toEqual([]);
  });

  it('offers an example request for every command', () => {
    const silent = AGENT_COMMANDS.filter(
      (command) => command.exampleKeys.length === 0
    ).map((command) => command.id);
    expect(silent).toEqual([]);
  });

  it('writes keywords, hints and names the way requests are normalized', () => {
    const words = [
      ...AGENT_COMMANDS.flatMap((command) => [
        ...command.keywords.flat(),
        ...(command.hints ?? []),
      ]),
      ...AGENT_CHAPTERS.flatMap((chapter) => chapter.names ?? []),
    ];
    // Lower case, umlauts written out, words apart by single spaces.
    expect(
      words.filter((word) => !/^[a-z0-9]+\*?( [a-z0-9]+\*?)*$/.test(word))
    ).toEqual([]);
  });
});

describe('the tour', () => {
  it('names every chapter once', () => {
    expect(duplicates(AGENT_CHAPTERS.map((chapter) => chapter.id))).toEqual([]);
  });
});

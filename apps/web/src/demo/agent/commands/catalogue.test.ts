import type { TranslationKey } from '@app/lib/i18n';
import de from '@app/lib/i18n/locales/de';
import en from '@app/lib/i18n/locales/en';
import { describe, expect, it } from 'vitest';
import type { KeywordGroup, Phrases } from '../core/catalogue';
import { resolvePhrases } from '../core/matcher';
import { AGENT_CHAPTERS } from '../scripts';
import { AGENT_COMMANDS, COMMAND_GROUPS } from './index';
import { phraseLookup } from './phrases';
import { TEST_PHRASES } from './test-phrases';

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
    const phrases = (group: Phrases | KeywordGroup | undefined) => {
      if (group === undefined) return [];
      const own = typeof group === 'object' && 'orChoices' in group;
      return resolvePhrases(own ? group.phrases : group, TEST_PHRASES);
    };
    const words = [
      ...AGENT_COMMANDS.flatMap((command) => [
        ...command.keywords.flatMap(phrases),
        ...phrases(command.hints),
        ...command.params.flatMap((param) =>
          param.kind === 'text' ? phrases(param.cues) : []
        ),
      ]),
      ...AGENT_CHAPTERS.flatMap((chapter) => chapter.names ?? []),
    ];
    // Lower case, words apart by single spaces, `*` only at a word's end.
    const word = '[\\p{Ll}\\p{Lo}\\p{M}\\p{N}]+\\*?';
    const shape = new RegExp(`^${word}( ${word})*$`, 'u');
    expect(words.filter((entry) => !shape.test(entry))).toEqual([]);
  });

  it('finds words in English and German for every translated keyword', () => {
    const keys = AGENT_COMMANDS.flatMap((command) => [
      ...command.keywords.map((group) =>
        typeof group === 'object' && 'orChoices' in group
          ? group.phrases
          : group
      ),
      command.hints,
    ]).filter((group): group is TranslationKey => typeof group === 'string');
    const empty = keys.filter(
      (key) =>
        phraseLookup([en])(key).length === 0 ||
        phraseLookup([de])(key).length === 0
    );
    expect(empty).toEqual([]);
  });
});

describe('the tour', () => {
  it('names every chapter once', () => {
    expect(duplicates(AGENT_CHAPTERS.map((chapter) => chapter.id))).toEqual([]);
  });
});

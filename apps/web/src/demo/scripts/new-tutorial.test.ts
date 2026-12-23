/**
 * The tutorial scaffold, run against fixture copies of the shared files in a
 * temporary folder (and once, dry, against the real tree): what it writes,
 * what it refuses, and that what it writes keeps every rule for a show.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { builtShow } from '../agent/show/built-show';
import { checkShow } from '../agent/show/core/quality';
import type { Show } from '../agent/show/define';
import {
  PATHS,
  planTutorial,
  runNewTutorial,
  TEMPLATE_DIR,
} from './new-tutorial';
import { WEB_ROOT } from './new-ui-kit';

const FIXTURES: Readonly<Record<string, string>> = {
  [PATHS.index]: `import { DEMO_PACK } from '../../seed/world';
import { AI_CHAPTER } from './ki-assistent';
import { ONBOARDING_CHAPTER } from './onboarding';

export const AGENT_CHAPTERS: readonly AgentChapter[] = [
  AI_CHAPTER,
  ONBOARDING_CHAPTER,
];

export const OTHER = [1];
`,
  [PATHS.en]: `export default {
  agentShowDayTitle: 'A day',
  agentShowDaySummary:
    'One working day.',
  showLabel: 'Presenting',
};
`,
  [PATHS.de]: `export default {
  demo: {
    agentShowDayTitle: 'Ein Tag',
    agentShowDaySummary: 'Ein Arbeitstag.',
    showLabel: 'Vorführung',
  },
};
`,
};

/** Not checked in, and within the folder whose modules a test may load. */
const TEMPORARY = join(WEB_ROOT, '.cache');

let root: string;
const lines: string[] = [];
const errors: string[] = [];

function run(...argv: string[]): number {
  return runNewTutorial([...argv, '--no-format'], {
    root,
    log: (line) => lines.push(line),
    error: (line) => errors.push(line),
  });
}

const read = (path: string) => readFileSync(join(root, path), 'utf8');
const script = (name: string) => join(PATHS.scripts, name);

/** Every file of the folder with its text. */
function snapshot(): Record<string, string> {
  return Object.fromEntries(
    readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .map((path) => [path, readFileSync(path, 'utf8')])
  );
}

beforeEach(() => {
  mkdirSync(TEMPORARY, { recursive: true });
  root = mkdtempSync(join(TEMPORARY, 'new-tutorial-'));
  for (const [path, text] of Object.entries(FIXTURES)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  lines.length = 0;
  errors.length = 0;
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const GOOD = ['--id=neue-kundin', '--world=kira', '--acts=anruf,was-fehlt'];

describe('a run over fixtures', () => {
  it('writes nothing on a dry run', () => {
    const before = snapshot();
    expect(run(...GOOD, '--dry-run')).toBe(0);
    expect(snapshot()).toEqual(before);
    expect(lines).toContain(`would write ${script('neue-kundin.ts')}`);
  });

  it('writes its files, with every act and no placeholder', () => {
    expect(run(...GOOD)).toBe(0);
    const files = ['.ts', '-practice.ts', '-pictures.tsx', '.test.ts'].map(
      (ending) => read(script(`neue-kundin${ending}`))
    );
    for (const text of files) expect(text).not.toMatch(/__\w+__|\/\*#/);
    const [show, practice, pictures] = files;
    expect(show).toContain('NEUE_KUNDIN_SHOW: Show');
    for (const act of ['ANRUF', 'WAS_FEHLT']) {
      expect(show).toContain(`const ${act}_ACT: ShowAct`);
      expect(practice).toContain(`export const ${act}_PRACTICE: Practice`);
    }
    for (const act of ['anruf', 'wasFehlt']) {
      expect(show).toContain(`picture: ${act}Picture`);
      expect(pictures).toContain(`export function ${act}Picture(`);
    }
  });

  it('registers the chapter last, with its import in order', () => {
    expect(run(...GOOD)).toBe(0);
    const index = read(PATHS.index);
    expect(index).toContain(
      "from './ki-assistent';\nimport { NEUE_KUNDIN_CHAPTER } from './neue-kundin';\nimport { ONBOARDING_CHAPTER }"
    );
    expect(index).toContain(
      '  ONBOARDING_CHAPTER,\n  NEUE_KUNDIN_CHAPTER,\n];\n\nexport const OTHER'
    );
  });

  it("puts its texts after the last show's, in both languages", () => {
    expect(run(...GOOD)).toBe(0);
    expect(read(PATHS.en)).toContain(
      "    'One working day.',\n  agentShowNeueKundinTitle: 'Tutorial “neue-kundin”',\n"
    );
    expect(read(PATHS.de)).toContain(
      "'Ein Arbeitstag.',\n    agentShowNeueKundinTitle: 'Neue kundin',\n"
    );
    // A second one goes after the first.
    expect(run('--id=noch-eine', '--world=kira', '--acts=anruf')).toBe(0);
    expect(read(PATHS.de)).toMatch(
      /agentShowNeueKundinSummary:\n.*,\n {4}agentShowNochEineTitle/
    );
  });

  it.each([
    ['an id twice', GOOD, 'neue-kundin.ts exists'],
    ['no id', ['--world=kira', '--acts=anruf'], '--id is missing'],
    ['a bad id', ['--id=Neu', '--world=kira', '--acts=anruf'], '--id "Neu"'],
    [
      'the whole tour as an id',
      ['--id=tour', '--world=kira', '--acts=anruf'],
      '--id tour is reserved',
    ],
    [
      'an id the chapter glob leaves out',
      ['--id=erste-steps', '--world=kira', '--acts=anruf'],
      'may not end in -steps, -practice or -pictures',
    ],
    [
      'an unknown world',
      ['--id=neu-hier', '--world=mars', '--acts=anruf'],
      '--world "mars" is not a world that a kit opens; choose kira',
    ],
    [
      'the default world, which no kit opens',
      ['--id=neu-hier', '--world=alpenblick', '--acts=anruf'],
      '--world "alpenblick" is not a world that a kit opens; choose kira',
    ],
    ['no acts', ['--id=neu-hier', '--world=kira'], '--acts is missing'],
    [
      'an act twice',
      ['--id=neu-hier', '--world=kira', '--acts=anruf,anruf'],
      '--acts names anruf twice',
    ],
    [
      'an act with the name of a tutorial scene',
      ['--id=neu-hier', '--world=kira', '--acts=ueberblick'],
      '--acts ueberblick is reserved',
    ],
    [
      "another chapter's constant",
      ['--id=onboarding', '--world=kira', '--acts=anruf'],
      'has a ONBOARDING_CHAPTER already',
    ],
    [
      "another show's texts",
      ['--id=day', '--world=kira', '--acts=anruf'],
      'has agentShowDayTitle already',
    ],
    ['an unknown option', [...GOOD, '--force'], "'--force'"],
  ])('refuses %s and writes nothing', (_, argv, message) => {
    expect(run(...GOOD)).toBe(0);
    const before = snapshot();
    expect(run(...argv)).toBe(2);
    expect(errors.join('\n')).toContain(message);
    expect(errors.join('\n')).toContain('Usage:');
    expect(snapshot()).toEqual(before);
  });

  it.each([
    [PATHS.index, '\n];', 'AGENT_CHAPTERS'],
    [PATHS.de, 'agentShowDaySummary', 'agentShow…Summary'],
  ])('exits 3 when %s lost its anchor', (path, anchor, message) => {
    writeFileSync(join(root, path), read(path).replaceAll(anchor, ''));
    const before = snapshot();
    expect(run(...GOOD)).toBe(3);
    expect(errors.join('\n')).toContain(message);
    expect(snapshot()).toEqual(before);
  });
});

describe('the real tree', () => {
  const options = {
    id: 'zz-probe',
    world: 'kira',
    acts: ['eins', 'zwei', 'drei'],
    dryRun: false,
    format: false,
  };

  it('has every anchor', () => {
    expect(planTutorial(options, WEB_ROOT).edits).toHaveLength(3);
    expect(existsSync(join(WEB_ROOT, script('zz-probe.ts')))).toBe(false);
  });

  it('gives the new show all it needs to keep every rule', async () => {
    // Written elsewhere, it reaches the real modules by their full paths.
    const agent = join(WEB_ROOT, 'src/demo/agent');
    for (const { path, text } of planTutorial(options, WEB_ROOT).files) {
      const reachable = text
        .replaceAll("'../../seed/", `'${agent}/../seed/`)
        .replaceAll("'../", `'${agent}/`)
        .replaceAll("'./kira-tag", `'${agent}/scripts/kira-tag`)
        .replaceAll("'@icon/", `'${WEB_ROOT}/src/components/icon/`);
      writeFileSync(join(root, path), reachable);
    }
    const { ZZ_PROBE_SHOW }: { ZZ_PROBE_SHOW: Show } = await import(
      join(root, script('zz-probe.ts'))
    );
    expect(ZZ_PROBE_SHOW.acts.map(({ id }) => id)).toEqual(options.acts);
    expect(checkShow(builtShow(ZZ_PROBE_SHOW))).toEqual([]);
  });
});

it('uses every template there is', () => {
  const written = planTutorial(
    {
      id: 'zz-probe',
      world: 'kira',
      acts: ['eins'],
      dryRun: true,
      format: false,
    },
    WEB_ROOT
  );
  expect(written.files).toHaveLength(readdirSync(TEMPLATE_DIR).length);
});

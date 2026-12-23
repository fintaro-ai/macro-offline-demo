/**
 * Scaffolds a tutorial for the offline demo: a show (`agent/show/`) with one
 * small working act per `--acts` entry, what the viewer then does alone, the
 * pictures of the acts, a test, and one entry each in the chapter list and the
 * English and German texts. `README.md` ("Make a tutorial") takes it from there.
 *
 *   bun src/demo/scripts/new-tutorial.ts --id=<id> --world=<pack id>
 *     --acts=<act>,<act>[,…] [--dry-run] [--no-format]
 *
 * Run from `apps/web` (or anywhere: paths resolve from this file). The files
 * come from `tutorial-template/`; every place to fill in has a comment that
 * begins with "Fill in:". `--world` has to be one that a kit opens
 * (`DemoWorldPack.kitIds`), which the default world is not. `--dry-run` prints
 * the files it would write and the edits it would make, and writes nothing.
 *
 * Exit codes: 0 done, 2 a bad option or a tutorial that exists, 3 an anchor
 * missing from a shared file (nothing is written then), 1 anything else.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs as parseOptions } from 'node:util';
import { TRANSITIONS } from '../agent/show/core/transitions';
import { CHOICE_ID, OVERVIEW_ID } from '../agent/show/practice/scene-ids';
import { DEMO_WORLD_PACKS } from '../seed/world';
import {
  AnchorError,
  insertAt,
  messageLine,
  pascalOf,
  type RunIo,
  type SharedEdit,
  UsageError,
  WEB_ROOT,
  withImport,
} from './new-ui-kit';

export const TEMPLATE_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  'tutorial-template'
);

export const PATHS = {
  scripts: 'src/demo/agent/scripts',
  index: 'src/demo/agent/scripts/index.ts',
  en: 'src/lib/i18n/locales/en/demo.ts',
  de: 'src/lib/i18n/locales/de.ts',
} as const;

const ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const SHORTEST_ID = 3;
const LONGEST_ID = 40;
/** What `?demo-tour` and the chapter glob (`tour-request.ts`) read otherwise. */
const RESERVED_IDS: readonly string[] = [
  'tour',
  'index',
  'areas',
  'replay',
  'soft-wait',
];
const NOT_A_CHAPTER = /-(?:steps|practice|pictures)$/;
/** Scenes a tutorial has beside its acts, and a show's last card. */
const RESERVED_ACTS: readonly string[] = [OVERVIEW_ID, CHOICE_ID, 'schluss'];
/** A tutorial's link names a kit, so its world has to be one a kit opens. */
const WORLDS = DEMO_WORLD_PACKS.filter(({ kitIds }) => kitIds.length > 0);

export type NewTutorialOptions = {
  id: string;
  world: string;
  acts: readonly string[];
  dryRun: boolean;
  format: boolean;
};

export type TutorialPlan = {
  files: { path: string; text: string }[];
  edits: SharedEdit[];
};

/** `was-fehlt` as a constant: `WAS_FEHLT`. */
function constantOf(id: string): string {
  return id.replaceAll('-', '_').toUpperCase();
}

/** `was-fehlt` as the beginning of a function's name: `wasFehlt`. */
function functionOf(id: string): string {
  const name = pascalOf(id);
  return name[0].toLowerCase() + name.slice(1);
}

/** `was-fehlt` in words, to begin with: "Was fehlt". */
function wordsOf(id: string): string {
  const words = id.replaceAll('-', ' ');
  return words[0].toUpperCase() + words.slice(1);
}

function checkName(option: string, name: string): string {
  if (!name) throw new UsageError(`${option} is missing`);
  const fits = name.length >= SHORTEST_ID && name.length <= LONGEST_ID;
  if (!fits || !ID_PATTERN.test(name))
    throw new UsageError(
      `${option} "${name}" must be ${SHORTEST_ID}-${LONGEST_ID} lowercase letters, digits and single dashes`
    );
  return name;
}

function checkId(id: string): string {
  checkName('--id', id);
  if (RESERVED_IDS.includes(id)) throw new UsageError(`--id ${id} is reserved`);
  if (NOT_A_CHAPTER.test(id))
    throw new UsageError(
      `--id ${id} may not end in -steps, -practice or -pictures: a tutorial's other files do`
    );
  return id;
}

function checkWorld(world: string): string {
  if (!world) throw new UsageError('--world is missing');
  const packs = WORLDS.map((pack) => pack.id);
  if (!packs.includes(world))
    throw new UsageError(
      `--world "${world}" is not a world that a kit opens; choose ${packs.join(' or ')}`
    );
  return world;
}

function checkActs(list: string): readonly string[] {
  const acts = list.split(',').map((act) => act.trim());
  for (const [at, act] of acts.entries()) {
    checkName('--acts', act);
    if (RESERVED_ACTS.includes(act))
      throw new UsageError(`--acts ${act} is reserved`);
    if (acts.indexOf(act) !== at)
      throw new UsageError(`--acts names ${act} twice`);
  }
  return acts;
}

function readArgv(argv: readonly string[]) {
  try {
    return parseOptions({
      args: [...argv],
      options: {
        id: { type: 'string', default: '' },
        world: { type: 'string', default: '' },
        acts: { type: 'string', default: '' },
        'dry-run': { type: 'boolean', default: false },
        'no-format': { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    }).values;
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : `${error}`);
  }
}

/** The options of a command line, or a UsageError naming the bad one. */
export function parseArgs(argv: readonly string[]): NewTutorialOptions {
  const values = readArgv(argv);
  if (values.help) throw new UsageError('help');
  return {
    id: checkId(values.id),
    world: checkWorld(values.world),
    acts: checkActs(values.acts),
    dryRun: values['dry-run'],
    format: !values['no-format'],
  };
}

// --- Templates --------------------------------------------------------------

const EACH_ACT =
  /^[ \t]*\/\*#each act\*\/\n([\s\S]*?)^[ \t]*\/\*#end\*\/(?:\n|$)/gm;

function fill(text: string, names: Readonly<Record<string, string>>): string {
  return Object.entries(names).reduce(
    (filled, [name, value]) => filled.replaceAll(`__${name}__`, value),
    text
  );
}

/**
 * A template filled in: what stands between the lines `/*#each act*\/` and
 * `/*#end*\/` comes once per act, with the act's `__act__`, `__ACT__`,
 * `__actName__`, `__actTitle__`, `__number__` and `__enter__`; `__id__`,
 * `__ID__`, `__Id__`, `__title__` and `__world__` are the tutorial's.
 */
export function renderTemplate(
  template: string,
  { id, world, acts }: Pick<NewTutorialOptions, 'id' | 'world' | 'acts'>
): string {
  const everyAct = (_: string, block: string) =>
    acts
      .map((act, at) =>
        fill(block, {
          act,
          ACT: constantOf(act),
          actName: functionOf(act),
          actTitle: wordsOf(act),
          number: `${at + 1}`,
          // The last kind, the figure's light, opens the first act.
          enter:
            TRANSITIONS[(at + TRANSITIONS.length - 1) % TRANSITIONS.length],
        })
      )
      .join('');
  return fill(template.replace(EACH_ACT, everyAct), {
    id,
    ID: constantOf(id),
    Id: pascalOf(id),
    title: wordsOf(id),
    world,
  });
}

/** A tutorial's files: name after the id ← template name. */
const TEMPLATES: Readonly<Record<string, string>> = {
  '.ts': 'show.ts.tmpl',
  '-practice.ts': 'practice.ts.tmpl',
  '-pictures.tsx': 'pictures.tsx.tmpl',
  '.test.ts': 'show.test.ts.tmpl',
};

// --- Shared edits -----------------------------------------------------------

/** Adds the chapter to the end of the list, with its import. */
function editIndex(text: string, id: string): SharedEdit {
  const path = PATHS.index;
  const name = `${constantOf(id)}_CHAPTER`;
  if (new RegExp(`\\b${name}\\b`).test(text))
    throw new UsageError(`${path} has a ${name} already; choose another --id`);
  const list = text.indexOf('export const AGENT_CHAPTERS');
  const close = list < 0 ? -1 : text.indexOf('\n];', list);
  if (close < 0)
    throw new AnchorError(
      `${path}: the "\\n];" closing AGENT_CHAPTERS is missing`
    );
  return {
    path,
    text: withImport(
      insertAt(text, close, `\n  ${name},`),
      path,
      `import { ${name} } from './${id}';`
    ),
    what: `chapter ${name}`,
    skipped: false,
  };
}

/** A show's summary, on its own line or on two. */
const SUMMARY = /^( +)agentShow\w+Summary:(?: '.*'|\n +'.*'),$/gm;

/** Adds the tutorial's title and summary after the last show's. */
function editTexts(
  path: string,
  text: string,
  id: string,
  { title, summary }: { title: string; summary: string }
): SharedEdit {
  const key = `agentShow${pascalOf(id)}`;
  if (text.includes(` ${key}Title:`))
    throw new UsageError(
      `${path} has ${key}Title already; choose another --id`
    );
  const last = [...text.matchAll(SUMMARY)].at(-1);
  if (!last)
    throw new AnchorError(`${path}: there is no agentShow…Summary to go after`);
  const [found, indent = ''] = last;
  const lines = [
    messageLine(indent, `${key}Title`, title),
    messageLine(indent, `${key}Summary`, summary),
  ];
  return {
    path,
    text: insertAt(text, last.index + found.length, `\n${lines.join('\n')}`),
    what: `${key}Title, ${key}Summary`,
    skipped: false,
  };
}

// --- Plan and run -----------------------------------------------------------

/** Everything the run would do, read from `root`; writes nothing. */
export function planTutorial(
  options: NewTutorialOptions,
  root: string,
  templates: string = TEMPLATE_DIR
): TutorialPlan {
  const { id } = options;
  const read = (path: string) => readFileSync(join(root, path), 'utf8');
  const files = Object.entries(TEMPLATES).map(([ending, template]) => ({
    path: join(PATHS.scripts, id + ending),
    text: renderTemplate(
      readFileSync(join(templates, template), 'utf8'),
      options
    ),
  }));
  for (const { path } of files)
    if (existsSync(join(root, path)))
      throw new UsageError(`${path} exists; choose another --id`);

  return {
    files,
    edits: [
      editIndex(read(PATHS.index), id),
      editTexts(PATHS.en, read(PATHS.en), id, {
        title: `Tutorial “${id}”`,
        summary: '{{name}} shows it, then you do it yourself.',
      }),
      editTexts(PATHS.de, read(PATHS.de), id, {
        title: wordsOf(id),
        summary: '{{name}} macht es vor, dann sind Sie an der Reihe.',
      }),
    ],
  };
}

const USAGE = `Usage: bun src/demo/scripts/new-tutorial.ts --id=<id> --world=<pack id>
  --acts=<act>,<act>[,…] [--dry-run] [--no-format]`;

function nextSteps({ id, world }: NewTutorialOptions): string[] {
  const kit = WORLDS.find((pack) => pack.id === world)?.kitIds[0];
  const script = join(PATHS.scripts, id);
  return [
    'Next (src/demo/README.md, "Make a tutorial"):',
    `  1. Write its own words: grep -n "Fill in" ${script}*`,
    `  2. bunx vitest run --project demo ${script}.test.ts src/demo/agent/runtime/tour-link.test.ts`,
    '  3. See it on the dev server: ?demo-tools&demo-start=signed-in&demo-locale=de' +
      `&demo-brand=${kit}&demo-tour=${id}&demo-tour-mode=lernen`,
  ];
}

/** Sorts the imports and wraps the lines, which depend on the names. */
function format(files: TutorialPlan['files'], root: string): void {
  const { status } = spawnSync(
    'bunx',
    [
      'biome',
      'check',
      '--write',
      '--linter-enabled=false',
      ...files.map(({ path }) => path),
    ],
    { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] }
  );
  if (status !== 0) throw new Error('biome could not format the new files');
}

/** The scaffold as a command: returns its exit code. */
export function runNewTutorial(
  argv: readonly string[],
  io: RunIo = {}
): number {
  const root = io.root ?? WEB_ROOT;
  const log = io.log ?? ((line: string) => console.log(line));
  const error = io.error ?? ((line: string) => console.error(line));
  try {
    const options = parseArgs(argv);
    const { files, edits } = planTutorial(options, root, io.templates);
    const would = options.dryRun ? 'would ' : '';
    for (const { path } of files) log(`${would}write ${path}`);
    for (const { path, what } of edits) log(`${would}edit ${path} (${what})`);
    if (options.dryRun) return 0;

    for (const { path, text } of [...files, ...edits])
      writeFileSync(join(root, path), text);
    if (options.format) format(files, root);
    for (const line of nextSteps(options)) log(line);
    return 0;
  } catch (caught) {
    if (caught instanceof UsageError) {
      if (caught.message !== 'help') error(`new-tutorial: ${caught.message}`);
      error(USAGE);
      return 2;
    }
    if (caught instanceof AnchorError) {
      error(`new-tutorial: ${caught.message}; nothing was written`);
      return 3;
    }
    error(`new-tutorial: ${caught instanceof Error ? caught.message : caught}`);
    return 1;
  }
}

if (import.meta.main) process.exit(runNewTutorial(process.argv.slice(2)));

/**
 * Scaffolds a new UI kit over the offline demo: a working kit folder
 * (`src/demo/variants/<id>/`) from `ui-kit-template/`, and one anchored entry
 * each in the variant registry, the shell map, the window chrome map
 * (windows layout) and the English and German texts. The `demo-ui-kit`
 * skill (`.agents/skills/demo-ui-kit/SKILL.md`) takes it from there.
 *
 *   bun src/demo/scripts/new-ui-kit.ts --id <id> --name <Name>
 *     [--layout pane|windows] [--short <2-3 letters>]
 *     [--hint-en "…"] [--hint-de "…"] [--native today|none]
 *     [--dry-run] [--force] [--no-format]
 *
 * Run from `apps/web` (or anywhere: paths resolve from this file).
 * `--dry-run` prints the files it would write and the edits it would make,
 * and writes nothing. `--force` writes over an existing kit folder (and
 * drops its `native-views.tsx` with `--native none`); the shared edits are
 * idempotent either way: an entry already there is kept and a missing text
 * is added. Even with `--force` it refuses an id that `shells.ts` gives to
 * another kit, and a layout other than the one `shells.ts` has for the id.
 *
 * Exit codes: 0 done, 2 a bad option or a kit that exists, 3 an anchor
 * missing from a shared file (nothing is written then), 1 anything else.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MACRO_WORDS } from '../variants/ui-request';

const HERE = dirname(fileURLToPath(import.meta.url));

/** `apps/web`, which every path below is relative to. */
export const WEB_ROOT = resolve(HERE, '../../..');
export const TEMPLATE_DIR = join(HERE, 'ui-kit-template');

export const PATHS = {
  variants: 'src/demo/variants',
  registry: 'src/demo/variants/registry.ts',
  shells: 'src/demo/variants/shells.ts',
  chromes: 'src/demo/variants/chromes.ts',
  en: 'src/lib/i18n/locales/en/demo-variants.ts',
  de: 'src/lib/i18n/locales/de.ts',
} as const;

export const SHELLS_ANCHOR = '// new-ui-kit: shells';
export const CHROMES_ANCHOR = '// new-ui-kit: chromes';
const DE_ANCHOR = '  demoVariants: {\n';

/** Ids a kit may not take: the `?demo-ui` words for Macro, and kit folders. */
export const RESERVED_IDS: readonly string[] = [
  ...MACRO_WORDS,
  'kit',
  'warmthunder',
];
/** Class prefixes taken by the shared layer and the first kit. */
const RESERVED_SHORTS: readonly string[] = ['kit', 'wt'];

const ID_PATTERN = /^[a-z][a-z0-9-]{2,23}$/;
const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} .&+-]{1,31}$/u;
const SHORT_PATTERN = /^[a-z]{2,3}$/;
/** The longest line the formatter keeps on one line. */
const LINE_WIDTH = 80;

export type KitLayoutChoice = 'pane' | 'windows';

export type NewKitOptions = {
  id: string;
  name: string;
  layout: KitLayoutChoice;
  /** The CSS class prefix. */
  short: string;
  hintEn: string;
  hintDe: string;
  /** Whether the kit starts with its own Today view. */
  native: boolean;
  dryRun: boolean;
  force: boolean;
  format: boolean;
};

/** A bad option or a kit that exists: exit 2. */
export class UsageError extends Error {}
/** A shared file lost its anchor: exit 3, nothing written. */
export class AnchorError extends Error {}

export type KitNames = {
  id: string;
  name: string;
  camel: string;
  pascal: string;
  short: string;
  layout: KitLayoutChoice;
};

export function camelOf(id: string): string {
  return id
    .split('-')
    .filter(Boolean)
    .map((part, index) =>
      index === 0 ? part : part[0].toUpperCase() + part.slice(1)
    )
    .join('');
}

export function pascalOf(id: string): string {
  const camel = camelOf(id);
  return camel[0].toUpperCase() + camel.slice(1);
}

/** The default class prefix: initials of a dashed id, else its first two letters. */
export function shortOf(id: string): string {
  const parts = id.split('-').filter((part) => /^[a-z]/.test(part));
  const short =
    parts.length > 1
      ? parts
          .map((part) => part[0])
          .join('')
          .slice(0, 3)
      : id.replace(/[^a-z]/g, '').slice(0, 2);
  return RESERVED_SHORTS.includes(short) ? `${short.slice(0, 1)}x` : short;
}

const VALUE_FLAGS = new Set([
  'id',
  'name',
  'layout',
  'short',
  'hint-en',
  'hint-de',
  'native',
]);
const BOOLEAN_FLAGS = new Set(['dry-run', 'force', 'no-format', 'help']);

type RawArgs = { values: Map<string, string>; flags: Set<string> };

/** Reads `--flag value` and `--flag=value`. */
function readArgv(argv: readonly string[]): RawArgs {
  const values = new Map<string, string>();
  const flags = new Set<string>();
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith('--')) throw new UsageError(`unexpected "${arg}"`);
    const [flag, inline] = arg.slice(2).split(/=(.*)/s, 2);
    if (BOOLEAN_FLAGS.has(flag)) {
      flags.add(flag);
      continue;
    }
    if (!VALUE_FLAGS.has(flag))
      throw new UsageError(`unknown option --${flag}`);
    if (inline === undefined) index += 1;
    const value = inline ?? argv[index];
    if (value === undefined) throw new UsageError(`--${flag} needs a value`);
    values.set(flag, value);
  }
  if (flags.has('help')) throw new UsageError('help');
  return { values, flags };
}

function checkId(id: string): string {
  if (!ID_PATTERN.test(id))
    throw new UsageError(
      `--id must match ${ID_PATTERN} (lowercase, 3-24 characters)`
    );
  if (RESERVED_IDS.includes(id)) throw new UsageError(`--id ${id} is reserved`);
  return id;
}

function checkName(name: string): string {
  if (!NAME_PATTERN.test(name))
    throw new UsageError(
      '--name must be 2-32 letters, digits, spaces or . & + - (an invented name)'
    );
  return name;
}

function checkShort(short: string): string {
  if (!SHORT_PATTERN.test(short) || RESERVED_SHORTS.includes(short))
    throw new UsageError(
      `--short must be 2-3 lowercase letters, not ${RESERVED_SHORTS.join(' or ')}`
    );
  return short;
}

function checkLayout(layout: string): KitLayoutChoice {
  if (layout !== 'pane' && layout !== 'windows')
    throw new UsageError('--layout must be pane or windows');
  return layout;
}

function checkNative(native: string): boolean {
  if (native !== 'today' && native !== 'none')
    throw new UsageError('--native must be today or none');
  return native === 'today';
}

/** The options of a command line, or a UsageError naming the bad one. */
export function parseArgs(argv: readonly string[]): NewKitOptions {
  const { values, flags } = readArgv(argv);
  const id = checkId(values.get('id') ?? '');
  return {
    id,
    name: checkName((values.get('name') ?? '').trim()),
    layout: checkLayout(values.get('layout') ?? 'pane'),
    short: checkShort(values.get('short') ?? shortOf(id)),
    hintEn: values.get('hint-en') ?? 'Another interface on top of Macro',
    hintDe: values.get('hint-de') ?? 'Eine andere Oberfläche auf Macro',
    native: checkNative(values.get('native') ?? 'today'),
    dryRun: flags.has('dry-run'),
    force: flags.has('force'),
    format: !flags.has('no-format'),
  };
}

export function namesOf(options: NewKitOptions): KitNames {
  return {
    id: options.id,
    name: options.name,
    camel: camelOf(options.id),
    pascal: pascalOf(options.id),
    short: options.short,
    layout: options.layout,
  };
}

// --- Templates --------------------------------------------------------------

const IF_LINE = /^\s*\/\*#if (!?)(windows|pane|native)\*\/\s*$/;
const ENDIF_LINE = /^\s*\/\*#endif\*\/\s*$/;

/**
 * A template filled in: `/*#if windows*\/` … `/*#endif*\/` lines (also
 * `pane`, `native` and `!native`) keep or drop what they enclose, and
 * `__id__`, `__Name__`, `__Pascal__`, `__camel__`, `__short__` and
 * `__layout__` become the kit's names.
 */
export function renderTemplate(
  template: string,
  names: KitNames,
  native: boolean
): string {
  const on: Record<string, boolean> = {
    windows: names.layout === 'windows',
    pane: names.layout === 'pane',
    native,
  };
  const stack: boolean[] = [];
  const kept: string[] = [];
  for (const line of template.split('\n')) {
    const open = IF_LINE.exec(line);
    if (open) {
      stack.push(open[1] === '!' ? !on[open[2]] : on[open[2]]);
      continue;
    }
    if (ENDIF_LINE.test(line)) {
      if (stack.pop() === undefined) throw new Error('#endif without #if');
      continue;
    }
    if (stack.every(Boolean)) kept.push(line);
  }
  if (stack.length > 0) throw new Error('#if without #endif');
  return kept
    .join('\n')
    .replaceAll('__Pascal__', names.pascal)
    .replaceAll('__Name__', names.name)
    .replaceAll('__camel__', names.camel)
    .replaceAll('__short__', names.short)
    .replaceAll('__layout__', names.layout)
    .replaceAll('__id__', names.id);
}

/** The kit folder's files: output name ← template name, for these options. */
export function kitFiles(
  names: KitNames,
  native: boolean
): Array<{ out: string; template: string }> {
  return [
    { out: 'shell.tsx', template: 'shell.tsx.tmpl' },
    { out: 'launcher.tsx', template: 'launcher.tsx.tmpl' },
    { out: 'catalog.ts', template: 'catalog.ts.tmpl' },
    { out: 'icons.tsx', template: 'icons.tsx.tmpl' },
    { out: 'state.ts', template: 'state.ts.tmpl' },
    ...(native
      ? [{ out: 'native-views.tsx', template: 'native-views.tsx.tmpl' }]
      : []),
    ...(names.layout === 'windows'
      ? [{ out: 'window-chrome.tsx', template: 'window-chrome.tsx.tmpl' }]
      : []),
    { out: `${names.id}.css`, template: 'kit.css.tmpl' },
    { out: 'README.md', template: 'README.md.tmpl' },
    { out: 'kit.test.ts', template: 'kit.test.ts.tmpl' },
    { out: 'shell.test.tsx', template: 'shell.test.tsx.tmpl' },
  ];
}

// --- Shared edits -----------------------------------------------------------

/** A TypeScript single-quoted string literal. */
export function quote(text: string): string {
  return `'${text.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
}

/** An object key as the formatter writes it: quoted only when it must be. */
function propertyKey(id: string): string {
  return /^[a-z][a-z0-9]*$/i.test(id) ? id : quote(id);
}

/** `key: 'value',` at `indent`, wrapped as the formatter wraps it. */
export function messageLine(
  indent: string,
  key: string,
  value: string
): string {
  const line = `${indent}${key}: ${quote(value)},`;
  if (line.length <= LINE_WIDTH) return line;
  return `${indent}${key}:\n${indent}  ${quote(value)},`;
}

export type KitMessage = { key: string; en: string; de: string };

/** The texts a scaffolded kit uses, in English and German (formal Sie). */
export function kitMessages(
  names: KitNames,
  options: Pick<NewKitOptions, 'hintEn' | 'hintDe' | 'native'>
): KitMessage[] {
  const c = names.camel;
  const messages: KitMessage[] = [
    { key: `panel${names.pascal}`, en: names.name, de: names.name },
    { key: `panel${names.pascal}Hint`, en: options.hintEn, de: options.hintDe },
    { key: `${c}Launcher`, en: 'Apps', de: 'Apps' },
    { key: `${c}Search`, en: 'Search', de: 'Suchen' },
    { key: `${c}New`, en: 'New', de: 'Neu' },
    { key: `${c}Exit`, en: 'Back to Macro', de: 'Zurück zu Macro' },
    {
      key: `${c}Loading`,
      en: 'Loading {{name}} …',
      de: '{{name}} wird geladen …',
    },
    { key: `${c}Workspace`, en: 'Workspace', de: 'Arbeitsbereich' },
    { key: `${c}Views`, en: 'Views', de: 'Ansichten' },
  ];
  if (!options.native) return messages;
  return [
    ...messages,
    { key: `${c}Today`, en: 'Today', de: 'Heute' },
    { key: `${c}TodayAgenda`, en: 'Agenda', de: 'Termine' },
    { key: `${c}TodayTasks`, en: 'Open tasks', de: 'Offene Aufgaben' },
    {
      key: `${c}TodayEmpty`,
      en: 'Nothing on the calendar today',
      de: 'Heute steht nichts im Kalender',
    },
    {
      key: `${c}TodayError`,
      en: 'This view could not be loaded',
      de: 'Diese Ansicht konnte nicht geladen werden',
    },
    { key: `${c}Retry`, en: 'Try again', de: 'Erneut versuchen' },
    {
      key: `${c}TaskDone`,
      en: 'Mark “{{name}}” done',
      de: '„{{name}}“ als erledigt markieren',
    },
  ];
}

export type SharedEdit = {
  path: string;
  /** The file's text after the edit; unchanged when `skipped`. */
  text: string;
  what: string;
  skipped: boolean;
};

export function insertAt(text: string, index: number, insert: string): string {
  return text.slice(0, index) + insert + text.slice(index);
}

/** The anchor line `anchor` (its indentation and start), or an AnchorError. */
function anchorLine(
  text: string,
  path: string,
  anchor: string
): { start: number; indent: string } {
  const match = new RegExp(
    `^([ \\t]*)${anchor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[ \\t]*$`,
    'm'
  ).exec(text);
  if (!match)
    throw new AnchorError(`${path}: the anchor "${anchor}" is missing`);
  return { start: match.index, indent: match[1] };
}

export function editRegistry(text: string, names: KitNames): SharedEdit {
  const path = PATHS.registry;
  if (text.includes(`id: ${quote(names.id)}`))
    return {
      path,
      text,
      what: `VARIANTS has ${names.id}`,
      skipped: true,
    };
  const what = `VARIANTS entry '${names.id}'`;
  const list = text.indexOf('export const VARIANTS');
  const close = list < 0 ? -1 : text.indexOf('\n];', list);
  if (close < 0)
    throw new AnchorError(`${path}: the "\\n];" closing VARIANTS is missing`);
  const entry = [
    '',
    '  {',
    `    id: ${quote(names.id)},`,
    `    nameKey: 'demoVariants.panel${names.pascal}',`,
    `    hintKey: 'demoVariants.panel${names.pascal}Hint',`,
    '  },',
  ].join('\n');
  return { path, text: insertAt(text, close, entry), what, skipped: false };
}

/** Adds `line` among the relative imports, in the formatter's order. */
export function withImport(text: string, path: string, line: string): string {
  const spec = /from '([^']+)'/.exec(line)?.[1] ?? '';
  const imports = [...text.matchAll(/^import [^\n]* from '([^']+)';$/gm)];
  if (imports.length === 0)
    throw new AnchorError(`${path}: no import line to place the shell's after`);
  const after = imports.find(
    (match) => match[1].startsWith('.') && match[1] > spec
  );
  if (after?.index !== undefined)
    return insertAt(text, after.index, `${line}\n`);
  const last = imports[imports.length - 1];
  const end = (last.index ?? 0) + last[0].length;
  return insertAt(text, end, `\n${line}`);
}

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The kit and layout `shells.ts` (its `text`) has for variant `id`, if any. */
export function registeredShell(
  text: string,
  id: string
): { kit: string; layout: string } | undefined {
  const key = escapeRegExp(propertyKey(id));
  const match = new RegExp(
    `^\\s*${key}: \\{\\s*kit: '([^']*)',\\s*layout: '([^']*)',`,
    'm'
  ).exec(text);
  if (!match) return undefined;
  return { kit: match[1], layout: match[2] };
}

export function editShells(text: string, names: KitNames): SharedEdit {
  const path = PATHS.shells;
  const registered = registeredShell(text, names.id);
  const key = propertyKey(names.id);
  if (
    registered ||
    new RegExp(`^\\s*${escapeRegExp(key)}: \\{`, 'm').test(text)
  )
    return {
      path,
      text,
      what: `${names.id} is registered${registered ? ` as ${registered.layout}` : ''}`,
      skipped: true,
    };
  const what = `shell entry '${names.id}' (${names.layout})`;
  const anchor = anchorLine(text, path, SHELLS_ANCHOR);
  const i = anchor.indent;
  const entry = [
    `${i}${key}: {`,
    `${i}  kit: ${quote(names.id)},`,
    `${i}  layout: ${quote(names.layout)},`,
    `${i}  component: ${names.pascal}Shell,`,
    `${i}},`,
    '',
  ].join('\n');
  const withEntry = insertAt(text, anchor.start, entry);
  return {
    path,
    text: withImport(
      withEntry,
      path,
      `import { ${names.pascal}Shell } from './${names.id}/shell';`
    ),
    what,
    skipped: false,
  };
}

export function editChromes(text: string, names: KitNames): SharedEdit {
  const path = PATHS.chromes;
  const key = propertyKey(names.id);
  if (text.includes(`${key}: () =>`))
    return {
      path,
      text,
      what: `${names.id} has its window chrome`,
      skipped: true,
    };
  const what = `window chrome '${names.id}'`;
  const anchor = anchorLine(text, path, CHROMES_ANCHOR);
  const i = anchor.indent;
  const load = `import('./${names.id}/window-chrome')`;
  const line = `${i}${key}: () => ${load},`;
  const entry =
    line.length <= LINE_WIDTH ? line : `${i}${key}: () =>\n${i}  ${load},`;
  return {
    path,
    text: insertAt(text, anchor.start, `${entry}\n`),
    what,
    skipped: false,
  };
}

/** The messages whose key is not yet a line in `text` at `indent`. */
function missingMessages(
  text: string,
  indent: string,
  messages: readonly KitMessage[]
): KitMessage[] {
  return messages.filter(
    (message) =>
      !new RegExp(`^${indent}${escapeRegExp(message.key)}:`, 'm').test(text)
  );
}

/**
 * The end of the last line of a kit text (a key in `keys`) in `text` at
 * `indent`, a wrapped value's second line included; -1 when there is none.
 */
function endOfLastKitLine(
  text: string,
  indent: string,
  keys: readonly string[]
): number {
  const pattern = new RegExp(
    `^${indent}(?:${keys.map(escapeRegExp).join('|')}):( '.*',|)$`,
    'gm'
  );
  let end = -1;
  for (const match of text.matchAll(pattern)) {
    end = (match.index ?? 0) + match[0].length;
    if (match[1] === '') end = text.indexOf('\n', end + 1);
  }
  return end;
}

export function editEnglish(
  text: string,
  names: KitNames,
  messages: readonly KitMessage[]
): SharedEdit {
  const path = PATHS.en;
  const missing = missingMessages(text, ' {2}', messages);
  if (missing.length === 0)
    return { path, text, what: "the kit's texts are there", skipped: true };
  const what = `${missing.length} English texts`;
  const lines = missing.map((message) =>
    messageLine('  ', message.key, message.en)
  );
  const after = endOfLastKitLine(
    text,
    ' {2}',
    messages.map((message) => message.key)
  );
  if (after >= 0)
    return {
      path,
      text: insertAt(text, after, `\n${lines.join('\n')}`),
      what,
      skipped: false,
    };
  const close = text.lastIndexOf('\n};');
  if (close < 0) throw new AnchorError(`${path}: the final "\\n};" is missing`);
  const block = [
    '',
    '',
    `  // ${names.name} (\`${names.id}\`), a UI kit: its texts start with \`${names.camel}\`.`,
    ...lines,
  ].join('\n');
  return { path, text: insertAt(text, close, block), what, skipped: false };
}

export function editGerman(
  text: string,
  messages: readonly KitMessage[]
): SharedEdit {
  const path = PATHS.de;
  const start = text.indexOf(DE_ANCHOR);
  if (start < 0)
    throw new AnchorError(`${path}: the line "  demoVariants: {" is missing`);
  const blockStart = start + DE_ANCHOR.length;
  const blockEnd = text.indexOf('\n  },', blockStart);
  const block = text.slice(blockStart, blockEnd < 0 ? undefined : blockEnd + 1);
  const missing = missingMessages(block, ' {4}', messages);
  if (missing.length === 0)
    return { path, text, what: "the kit's texts are there", skipped: true };
  const lines = `${missing
    .map((message) => messageLine('    ', message.key, message.de))
    .join('\n')}\n`;
  const after = endOfLastKitLine(
    block,
    ' {4}',
    messages.map((message) => message.key)
  );
  return {
    path,
    text: insertAt(
      text,
      after >= 0 ? blockStart + after + 1 : blockStart,
      lines
    ),
    what: `${missing.length} German texts`,
    skipped: false,
  };
}

// --- Plan and run -----------------------------------------------------------

export type KitPlan = {
  names: KitNames;
  dir: string;
  files: Array<{ path: string; text: string }>;
  edits: SharedEdit[];
  /** Files of an earlier run this one no longer has, removed on write. */
  stale: string[];
};

/** Everything the run would do, read from `root`; writes nothing. */
export function planKit(
  options: NewKitOptions,
  root: string,
  templates: string = TEMPLATE_DIR
): KitPlan {
  const names = namesOf(options);
  const dir = join(PATHS.variants, names.id);
  const read = (path: string) => readFileSync(join(root, path), 'utf8');
  const registry = read(PATHS.registry);
  if (!options.force) {
    if (existsSync(join(root, dir)))
      throw new UsageError(`${dir} exists (pass --force to write over it)`);
    if (registry.includes(`id: ${quote(names.id)}`))
      throw new UsageError(`the variant ${names.id} is registered already`);
  }
  const shells = read(PATHS.shells);
  const registered = registeredShell(shells, names.id);
  if (registered && registered.kit !== names.id)
    throw new UsageError(
      `the variant ${names.id} belongs to the kit ${registered.kit} in ${PATHS.shells}`
    );
  if (registered && registered.layout !== names.layout)
    throw new UsageError(
      `${names.id} is registered as ${registered.layout} in ${PATHS.shells}; ` +
        `pass --layout ${registered.layout}, or remove its entries from ` +
        `${PATHS.shells} and ${PATHS.chromes} first`
    );
  const english = read(PATHS.en);
  const taken = new RegExp(`^\\s+${names.camel}[A-Z]\\w*:`, 'm');
  if (!options.force && taken.test(english))
    throw new UsageError(
      `demoVariants already has texts starting with "${names.camel}"`
    );
  const messages = kitMessages(names, options);
  const edits = [
    editRegistry(registry, names),
    editShells(shells, names),
    ...(names.layout === 'windows'
      ? [editChromes(read(PATHS.chromes), names)]
      : []),
    editEnglish(english, names, messages),
    editGerman(read(PATHS.de), messages),
  ];
  const files = kitFiles(names, options.native).map((file) => ({
    path: join(dir, file.out),
    text: renderTemplate(
      readFileSync(join(templates, file.template), 'utf8'),
      names,
      options.native
    ),
  }));
  // A rerun without the kit's own view drops the file that would draw it.
  const stale = options.native
    ? []
    : [join(dir, 'native-views.tsx')].filter((path) =>
        existsSync(join(root, path))
      );
  return { names, dir, files, edits, stale };
}

/** Writes the plan: the kit's files, then the shared edits. */
export function applyPlan(plan: KitPlan, root: string): void {
  mkdirSync(join(root, plan.dir), { recursive: true });
  for (const file of plan.files)
    writeFileSync(join(root, file.path), file.text);
  for (const edit of plan.edits)
    if (!edit.skipped) writeFileSync(join(root, edit.path), edit.text);
  for (const path of plan.stale) rmSync(join(root, path));
}

export type RunIo = {
  root?: string;
  templates?: string;
  log?: (line: string) => void;
  error?: (line: string) => void;
};

const USAGE = `Usage: bun src/demo/scripts/new-ui-kit.ts --id <id> --name <Name>
  [--layout pane|windows] [--short <2-3 letters>] [--hint-en "…"] [--hint-de "…"]
  [--native today|none] [--dry-run] [--force] [--no-format]`;

function nextSteps(names: KitNames): string[] {
  return [
    'Next:',
    '  1. Check the German texts, then: bun run i18n:status --accept de',
    `  2. bunx vitest run --project demo src/demo/variants/${names.id} src/demo/variants/kits.test.ts`,
    '     (kits.test.ts fails on the README until every TODO(kit) is written)',
    `  3. Open ?demo-ui=${names.id} on the dev server and see the skeleton work`,
    '  4. Build the kit with the demo-ui-kit skill (.agents/skills/demo-ui-kit/SKILL.md)',
  ];
}

/** The scaffold as a command: returns its exit code. */
export function runNewUiKit(argv: readonly string[], io: RunIo = {}): number {
  const root = io.root ?? WEB_ROOT;
  const log = io.log ?? ((line: string) => console.log(line));
  const error = io.error ?? ((line: string) => console.error(line));
  try {
    const options = parseArgs(argv);
    const plan = planKit(options, root, io.templates);
    const verb = options.dryRun ? 'would write' : 'write';
    for (const file of plan.files) log(`${verb} ${file.path}`);
    for (const path of plan.stale)
      log(`${options.dryRun ? 'would remove' : 'remove'} ${path}`);
    for (const edit of plan.edits)
      log(
        edit.skipped
          ? `keep  ${edit.path} (${edit.what})`
          : `${options.dryRun ? 'would edit' : 'edit'} ${edit.path} (${edit.what})`
      );
    if (options.dryRun) return 0;
    applyPlan(plan, root);
    if (options.format) {
      const sources = plan.files
        .map((file) => file.path)
        .filter((path) => /\.tsx?$/.test(path));
      spawnSync('bunx', ['biome', 'format', '--write', ...sources], {
        cwd: root,
        stdio: 'inherit',
      });
    }
    for (const line of nextSteps(plan.names)) log(line);
    return 0;
  } catch (caught) {
    if (caught instanceof UsageError) {
      if (caught.message !== 'help') error(`new-ui-kit: ${caught.message}`);
      error(USAGE);
      return 2;
    }
    if (caught instanceof AnchorError) {
      error(`new-ui-kit: ${caught.message}; nothing was written`);
      return 3;
    }
    error(`new-ui-kit: ${caught instanceof Error ? caught.message : caught}`);
    return 1;
  }
}

/** The template files there are, for the test. */
export function templateNames(templates: string = TEMPLATE_DIR): string[] {
  return readdirSync(templates).sort();
}

if (import.meta.main) process.exit(runNewUiKit(process.argv.slice(2)));

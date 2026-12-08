/**
 * The UI kit scaffold, run against fixture copies of the shared files in a
 * temporary folder (and once, dry, against the real tree): what it writes,
 * that a second run changes nothing, and its exit codes.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  camelOf,
  kitFiles,
  namesOf,
  PATHS,
  parseArgs,
  pascalOf,
  renderTemplate,
  runNewUiKit,
  shortOf,
  TEMPLATE_DIR,
  templateNames,
  UsageError,
  WEB_ROOT,
} from './new-ui-kit';

const FIXTURES: Record<keyof typeof PATHS, string | undefined> = {
  variants: undefined,
  registry: `import type { TranslationKey } from '@app/lib/i18n';

export const VARIANTS: readonly VariantInfo[] = [
  {
    id: 'warmthunder',
    nameKey: 'demoVariants.panelWarmthunder',
    hintKey: 'demoVariants.panelWarmthunderHint',
  },
  {
    id: 'warmthunder-tabs',
    nameKey: 'demoVariants.panelWarmthunderTabs',
    hintKey: 'demoVariants.panelWarmthunderTabsHint',
  },
];

export const OTHER = [1];
`,
  shells: `import type { Component } from 'solid-js';
import type { KitLayout, KitShellProps } from './kit/kit-root';
import { WarmthunderShell } from './warmthunder/shell';

export const SHELLS: Readonly<Record<string, KitShell>> = {
  warmthunder: {
    kit: 'warmthunder',
    layout: 'windows',
    component: WarmthunderShell,
  },
  'warmthunder-tabs': {
    kit: 'warmthunder',
    layout: 'tabs',
    component: WarmthunderShell,
  },
  // new-ui-kit: shells
};
`,
  chromes: `export const CHROMES: Readonly<Record<string, () => Promise<ChromeModule>>> = {
  // new-ui-kit: chromes
};
`,
  en: `export default {
  panelWarmthunder: 'Warmthunder',
  wtMoodHome: 'Where the day starts',
};
`,
  de: `export default {
  nav: {
    home: 'Start',
  },
  demoVariants: {
    panelWarmthunder: 'Warmthunder',
  },
};
`,
};

let root: string;
const lines: string[] = [];
const errors: string[] = [];

function run(...argv: string[]): number {
  return runNewUiKit([...argv, '--no-format'], {
    root,
    log: (line) => lines.push(line),
    error: (line) => errors.push(line),
  });
}

const read = (path: string) => readFileSync(join(root, path), 'utf8');

function snapshot(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(PATHS)
      .filter(([key]) => key !== 'variants')
      .map(([, path]) => [path, read(path)])
  );
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'new-ui-kit-'));
  for (const [key, text] of Object.entries(FIXTURES)) {
    const path = join(root, PATHS[key as keyof typeof PATHS]);
    mkdirSync(text === undefined ? path : dirname(path), { recursive: true });
    if (text !== undefined) writeFileSync(path, text);
  }
  lines.length = 0;
  errors.length = 0;
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('names', () => {
  it('derives the code names from the id', () => {
    expect(camelOf('probe-desk')).toBe('probeDesk');
    expect(pascalOf('probe-desk')).toBe('ProbeDesk');
    expect(shortOf('probe-desk')).toBe('pd');
    expect(shortOf('lumen')).toBe('lu');
    expect(shortOf('wt-thing')).toBe('wx');
  });

  it('rejects bad ids, names, layouts and prefixes', () => {
    const bad = [
      ['--id', 'Ab', '--name', 'Okay'],
      ['--id', '9lives', '--name', 'Okay'],
      ['--id', 'macro', '--name', 'Okay'],
      ['--id', 'original', '--name', 'Okay'],
      ['--id', 'warmthunder', '--name', 'Okay'],
      ['--id', 'lumen', '--name', 'X'],
      ['--id', 'lumen', '--name', 'A'.repeat(33)],
      ['--id', 'lumen', '--name', 'Okay', '--layout', 'tabs'],
      ['--id', 'lumen', '--name', 'Okay', '--short', 'wt'],
      ['--id', 'lumen', '--name', 'Okay', '--short', 'abcd'],
      ['--id', 'lumen', '--name', 'Okay', '--native', 'all'],
      ['--id', 'lumen', '--name', 'Okay', '--bogus'],
    ];
    for (const argv of bad) expect(() => parseArgs(argv)).toThrow(UsageError);
  });

  it('reads both option spellings with defaults', () => {
    const options = parseArgs(['--id=lumen', '--name', 'Lumen Desk']);
    expect(options).toMatchObject({
      id: 'lumen',
      name: 'Lumen Desk',
      layout: 'pane',
      short: 'lu',
      native: true,
      dryRun: false,
    });
  });
});

describe('templates', () => {
  it('has a template for every file a kit can get', () => {
    const names = namesOf(
      parseArgs(['--id', 'lumen', '--name', 'Lumen', '--layout', 'windows'])
    );
    const used = kitFiles(names, true).map((file) => file.template);
    expect([...new Set(used)].sort()).toEqual(templateNames());
  });

  it('keeps the blocks of the chosen layout and fills every name', () => {
    const names = namesOf(parseArgs(['--id', 'lumen-desk', '--name', 'Lumen']));
    const text = renderTemplate(
      [
        'a __id__ __Pascal__ __camel__ __short__ __Name__ __layout__',
        '/*#if windows*/',
        'win',
        '/*#endif*/',
        '/*#if pane*/',
        'pane',
        '/*#endif*/',
        '/*#if native*/',
        'native',
        '/*#if windows*/',
        'nested',
        '/*#endif*/',
        '/*#endif*/',
      ].join('\n'),
      names,
      true
    );
    expect(text).toBe(
      'a lumen-desk LumenDesk lumenDesk ld Lumen pane\npane\nnative'
    );
  });

  it('leaves no placeholder or marker in any rendered template', () => {
    for (const layout of ['pane', 'windows'])
      for (const native of [true, false]) {
        const names = namesOf(
          parseArgs(['--id', 'lumen', '--name', 'Lumen', '--layout', layout])
        );
        for (const file of kitFiles(names, native)) {
          const text = renderTemplate(
            readFileSync(join(TEMPLATE_DIR, file.template), 'utf8'),
            names,
            native
          );
          expect(text, file.out).not.toMatch(/__[A-Za-z]+__|\/\*#/);
        }
      }
  });
});

describe('a run over fixtures', () => {
  it('writes nothing on a dry run', () => {
    const before = snapshot();
    expect(run('--id', 'lumen', '--name', 'Lumen', '--dry-run')).toBe(0);
    expect(snapshot()).toEqual(before);
    expect(existsSync(join(root, PATHS.variants, 'lumen'))).toBe(false);
    expect(lines.some((line) => line.startsWith('would write'))).toBe(true);
  });

  it('scaffolds a pane kit and registers it once', () => {
    expect(run('--id', 'lumen', '--name', 'Lumen', '--hint-de', "Sie's")).toBe(
      0
    );
    const dir = join(PATHS.variants, 'lumen');
    for (const file of [
      'shell.tsx',
      'launcher.tsx',
      'native-views.tsx',
      'lumen.css',
      'README.md',
    ])
      expect(existsSync(join(root, dir, file)), file).toBe(true);
    expect(existsSync(join(root, dir, 'window-chrome.tsx'))).toBe(false);

    expect(read(PATHS.registry)).toContain(
      "  {\n    id: 'lumen',\n    nameKey: 'demoVariants.panelLumen',"
    );
    expect(read(PATHS.registry)).toMatch(
      /hintKey: 'demoVariants\.panelLumenHint',\n {2}},\n\];/
    );
    const shells = read(PATHS.shells);
    expect(shells).toContain(
      "import { LumenShell } from './lumen/shell';\nimport { WarmthunderShell }"
    );
    expect(shells).toContain(
      "  lumen: {\n    kit: 'lumen',\n    layout: 'pane',\n    component: LumenShell,\n  },\n  // new-ui-kit: shells"
    );
    expect(read(PATHS.chromes)).toBe(FIXTURES.chromes);
    expect(read(PATHS.en)).toContain(
      "\n\n  // Lumen (`lumen`), a UI kit: its texts start with `lumen`.\n  panelLumen: 'Lumen',"
    );
    expect(read(PATHS.en)).toContain(
      "  lumenTaskDone: 'Mark “{{name}}” done',\n};"
    );
    expect(read(PATHS.de)).toContain(
      "  demoVariants: {\n    panelLumen: 'Lumen',\n    panelLumenHint: 'Sie\\'s',"
    );

    const after = snapshot();
    lines.length = 0;
    expect(run('--id', 'lumen', '--name', 'Lumen', '--force')).toBe(0);
    expect(snapshot()).toEqual(after);
    expect(lines).toContain(
      `keep  ${PATHS.shells} (lumen is registered as pane)`
    );
    expect(lines).toContain(`keep  ${PATHS.en} (the kit's texts are there)`);
  });

  it('gives a windows kit its window chrome', () => {
    expect(
      run('--id', 'probe-desk', '--name', 'Probe', '--layout', 'windows')
    ).toBe(0);
    expect(
      existsSync(join(root, PATHS.variants, 'probe-desk', 'window-chrome.tsx'))
    ).toBe(true);
    expect(read(PATHS.chromes)).toContain(
      "  'probe-desk': () => import('./probe-desk/window-chrome'),\n  // new-ui-kit: chromes"
    );
    expect(read(PATHS.shells)).toContain("  'probe-desk': {");
    expect(read(PATHS.en)).toContain("  probeDeskExit: 'Back to Macro',");
  });

  it('wraps a long text the way the formatter does', () => {
    const hint =
      'A very long description of this kit that cannot fit on one line';
    expect(run('--id', 'lumen', '--name', 'Lumen', '--hint-en', hint)).toBe(0);
    expect(read(PATHS.en)).toContain(`  panelLumenHint:\n    '${hint}',`);
  });

  it('leaves out its own view with --native none', () => {
    expect(run('--id', 'lumen', '--name', 'Lumen', '--native', 'none')).toBe(0);
    expect(
      existsSync(join(root, PATHS.variants, 'lumen', 'native-views.tsx'))
    ).toBe(false);
    expect(read(PATHS.en)).not.toContain('lumenToday');
  });

  it('refuses a layout change even with --force', () => {
    expect(
      run('--id', 'probe-desk', '--name', 'Probe', '--layout', 'windows')
    ).toBe(0);
    const before = snapshot();
    const shell = read(join(PATHS.variants, 'probe-desk', 'shell.tsx'));
    expect(
      run(
        '--id',
        'probe-desk',
        '--name',
        'Probe',
        '--layout',
        'pane',
        '--force'
      )
    ).toBe(2);
    expect(errors.join('\n')).toContain('probe-desk is registered as windows');
    expect(snapshot()).toEqual(before);
    expect(read(join(PATHS.variants, 'probe-desk', 'shell.tsx'))).toBe(shell);
  });

  it('refuses with --force a variant id another kit owns', () => {
    const before = snapshot();
    expect(run('--id', 'warmthunder-tabs', '--name', 'Tabs', '--force')).toBe(
      2
    );
    expect(errors.join('\n')).toContain('belongs to the kit warmthunder');
    expect(snapshot()).toEqual(before);
    expect(existsSync(join(root, PATHS.variants, 'warmthunder-tabs'))).toBe(
      false
    );
  });

  it('adds only the missing texts when --force adds the own view', () => {
    expect(run('--id', 'lumen', '--name', 'Lumen', '--native', 'none')).toBe(0);
    expect(run('--id', 'lumen', '--name', 'Lumen', '--force')).toBe(0);
    expect(
      existsSync(join(root, PATHS.variants, 'lumen', 'native-views.tsx'))
    ).toBe(true);
    const english = read(PATHS.en);
    const german = read(PATHS.de);
    for (const text of [english, german]) {
      expect(text.match(/panelLumen:/g)).toHaveLength(1);
      expect(text).toContain('lumenToday:');
      expect(text).toContain('lumenRetry:');
    }
    // The new texts follow the kit's others, not a second comment header.
    expect(english.match(/a UI kit: its texts/g)).toHaveLength(1);
    expect(english).toContain("  lumenViews: 'Views',\n  lumenToday: 'Today',");
    expect(german).toContain(
      "    lumenViews: 'Ansichten',\n    lumenToday: 'Heute',"
    );
    expect(german).toContain("    panelWarmthunder: 'Warmthunder',\n  },");

    const after = snapshot();
    expect(run('--id', 'lumen', '--name', 'Lumen', '--force')).toBe(0);
    expect(snapshot()).toEqual(after);

    expect(
      run('--id', 'lumen', '--name', 'Lumen', '--native', 'none', '--force')
    ).toBe(0);
    expect(
      existsSync(join(root, PATHS.variants, 'lumen', 'native-views.tsx'))
    ).toBe(false);
  });

  it('exits 2 for a kit that exists or a taken text prefix', () => {
    expect(run('--id', 'lumen', '--name', 'Lumen')).toBe(0);
    expect(run('--id', 'lumen', '--name', 'Lumen')).toBe(2);
    expect(run('--id', 'wt-mood', '--name', 'Mood', '--short', 'mo')).toBe(2);
    expect(errors.join('\n')).toContain('wtMood');
  });

  it('exits 2 with usage for a bad option', () => {
    expect(run('--id', 'X', '--name', 'Lumen')).toBe(2);
    expect(errors.some((line) => line.startsWith('Usage:'))).toBe(true);
  });

  it('exits 3 and writes nothing when an anchor is missing', () => {
    writeFileSync(
      join(root, PATHS.shells),
      FIXTURES.shells?.replace('  // new-ui-kit: shells\n', '') ?? ''
    );
    const before = snapshot();
    expect(run('--id', 'lumen', '--name', 'Lumen')).toBe(3);
    expect(snapshot()).toEqual(before);
    expect(existsSync(join(root, PATHS.variants, 'lumen'))).toBe(false);
    expect(errors.join('\n')).toContain('new-ui-kit: shells');
  });
});

describe('the real tree', () => {
  it('has every anchor (dry runs of both layouts)', () => {
    for (const layout of ['pane', 'windows']) {
      const code = runNewUiKit(
        [
          '--id',
          'zz-probe',
          '--name',
          'Probe',
          '--layout',
          layout,
          '--dry-run',
        ],
        { root: WEB_ROOT, log: () => undefined, error: (l) => errors.push(l) }
      );
      expect(code, errors.join('\n')).toBe(0);
    }
    expect(existsSync(join(WEB_ROOT, PATHS.variants, 'zz-probe'))).toBe(false);
  });
});

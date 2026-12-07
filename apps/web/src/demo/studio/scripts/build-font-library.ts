// Builds the Branding Studio's font library: the families `fonts/library-list.ts`
// names, as latin and latin-ext woff2 files under `fonts/library/<id>/` with
// their licence, and `fonts/library-data.ts` describing them.
//
//   bun apps/web/src/demo/studio/scripts/build-font-library.ts [--only <id,id>]
//       [--latin-ext] [--update]
//
// By default each family ships its latin subset only (every German and
// English character, about 30 KB a family); `--latin-ext` adds latin-ext
// (Central European letters), which roughly doubles the library to ~12 MB.
// The 30 core faces in `registry-data.ts` always ship both.
//
// Each family comes unchanged from its npm package, read through jsDelivr's
// npm mirror: `@fontsource-variable/<id>` (one `wght` file per subset) when it
// is not much larger than the static pair, else `@fontsource/<id>` at 400 and
// the boldest of 700/600/800/500 the family has. A family already in
// `library-data.ts` keeps the package and version recorded in its `source`,
// so a rerun writes the same files; `--update` takes each package's latest
// version and chooses between variable and static again. New families take
// the latest version. The licence notice stays in the licence file copied
// beside the woff2; the data records only the SPDX id.
// Families whose licence is not OFL-1.1 or Apache-2.0 are skipped, and so are
// families without a latin subset. Network access is needed for this script
// only; the demo never fetches these files from anywhere but its own build.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { LIBRARY_FONT_RECORDS } from '../fonts/library-data';
import {
  LIBRARY_CATEGORIES,
  LIBRARY_FAMILIES,
  type LibraryCategory,
} from '../fonts/library-list';
import { BUNDLED_FONTS_BY_ID } from '../fonts/registry-data';

const HERE = resolve(fileURLToPath(import.meta.url), '..');
const FONTS_DIR = resolve(HERE, '../fonts');
const LIBRARY_DIR = resolve(FONTS_DIR, 'library');
const DATA_FILE = resolve(FONTS_DIR, 'library-data.ts');

const API = 'https://api.fontsource.org/v1';
const NPM_REGISTRY = 'https://registry.npmjs.org';
const JSDELIVR_DATA = 'https://data.jsdelivr.com/v1/packages/npm';
const JSDELIVR_NPM = 'https://cdn.jsdelivr.net/npm';

/** A variable file is taken while it is at most this much larger than the static pair. */
const VARIABLE_SIZE_FACTOR = 1.4;
const ALL_SUBSETS = ['latin', 'latin-ext'] as const;
let SUBSETS: readonly Subset[] = ['latin'];
const BOLD_CANDIDATES = [700, 600, 800, 500, 900];
const LICENSES = ['OFL-1.1', 'Apache-2.0'] as const;

type Subset = (typeof ALL_SUBSETS)[number];
type License = (typeof LICENSES)[number];

type FamilyInfo = {
  id: string;
  family: string;
  subsets: string[];
  weights: number[];
  variable: boolean;
  license: string;
  unicodeRange: Record<string, string>;
};

type PackageFiles = { version: string; sizes: Map<string, number> };

type LibraryFile = {
  file: string;
  subset: Subset;
  weight: string;
  bytes: number;
};

type LibraryRecord = {
  id: string;
  family: string;
  category: LibraryCategory;
  license: License;
  source: string;
  variable: boolean;
  weightRange: [number, number];
  weights: number[];
  files: LibraryFile[];
};

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return (await response.json()) as T;
}

async function getBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** Package and version of each family built before, by id (`source`). */
type Pin = { name: string; version: string };
let PINS = new Map<string, Pin>();

function pinsFromData(): Map<string, Pin> {
  const pins = new Map<string, Pin>();
  for (const record of LIBRARY_FONT_RECORDS) {
    const at = record.source.lastIndexOf('@');
    if (at <= 0) continue;
    pins.set(record.id, {
      name: record.source.slice(0, at),
      version: record.source.slice(at + 1),
    });
  }
  return pins;
}

async function packageFiles(
  name: string,
  pinned?: string
): Promise<PackageFiles | undefined> {
  let version = pinned;
  if (!version) {
    const latest = await fetch(`${NPM_REGISTRY}/${name}/latest`);
    if (!latest.ok) return undefined;
    ({ version } = (await latest.json()) as { version: string });
  }
  const listing = await getJson<{ files: { name: string; size: number }[] }>(
    `${JSDELIVR_DATA}/${name}@${version}?structure=flat`
  );
  return {
    version,
    sizes: new Map(listing.files.map((file) => [file.name, file.size])),
  };
}

function boldOf(weights: readonly number[]): number | undefined {
  return BOLD_CANDIDATES.find((weight) => weights.includes(weight));
}

async function buildFamily(
  id: string,
  category: LibraryCategory
): Promise<LibraryRecord | string> {
  const info = await getJson<FamilyInfo>(`${API}/fonts/${id}`);
  const license = LICENSES.find((entry) => entry === info.license);
  if (!license) return `licence ${info.license}`;
  if (!info.subsets.includes('latin')) return 'no latin subset';
  const subsets = SUBSETS.filter((subset) => info.subsets.includes(subset));

  const regular = info.weights.includes(400) ? 400 : info.weights[0];
  const bold = boldOf(info.weights.filter((weight) => weight !== regular));
  const staticWeights = bold ? [regular, bold] : [regular];

  const pin = PINS.get(id);
  const staticPackage = `@fontsource/${id}`;
  const variablePackage = `@fontsource-variable/${id}`;
  const staticPkg = await packageFiles(
    staticPackage,
    pin?.name === staticPackage ? pin.version : undefined
  );
  if (!staticPkg) return 'no @fontsource package';
  const staticName = (subset: Subset, weight: number) =>
    `${id}-${subset}-${weight}-normal.woff2`;
  const staticSize = (subset: Subset) =>
    staticWeights.reduce(
      (sum, weight) =>
        sum +
        (staticPkg.sizes.get(`/files/${staticName(subset, weight)}`) ?? 0),
      0
    );

  let variable: PackageFiles | undefined;
  let axisRange: [number, number] | undefined;
  const pinnedStatic = pin?.name === staticPackage;
  if (info.variable && staticWeights.length > 1 && !pinnedStatic) {
    variable = await packageFiles(
      variablePackage,
      pin?.name === variablePackage ? pin.version : undefined
    );
    const axes = await fetch(`${API}/variable/${id}`);
    if (axes.ok) {
      const body = (await axes.json()) as {
        axes?: { wght?: { min: string; max: string } };
      };
      if (body.axes?.wght) {
        axisRange = [Number(body.axes.wght.min), Number(body.axes.wght.max)];
      }
    }
  }
  const variableName = (subset: Subset) => `${id}-${subset}-wght-normal.woff2`;
  const variableSize = (subset: Subset) =>
    variable?.sizes.get(`/files/${variableName(subset)}`) ?? 0;
  // A pinned variable family stays variable; the size test chooses otherwise.
  const pinnedVariable = pin?.name === variablePackage;
  const useVariable =
    variable !== undefined &&
    axisRange !== undefined &&
    subsets.every(
      (subset) =>
        variableSize(subset) > 0 &&
        (pinnedVariable ||
          variableSize(subset) <= staticSize(subset) * VARIABLE_SIZE_FACTOR)
    );

  const pkg = useVariable && variable ? variable : staticPkg;
  const pkgName = useVariable
    ? `@fontsource-variable/${id}`
    : `@fontsource/${id}`;
  const base = `${JSDELIVR_NPM}/${pkgName}@${pkg.version}`;

  const dir = resolve(LIBRARY_DIR, id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });

  const files: LibraryFile[] = [];
  for (const subset of subsets) {
    const entries: { name: string; weight: string }[] = useVariable
      ? [
          {
            name: variableName(subset),
            weight: `${axisRange?.[0]} ${axisRange?.[1]}`,
          },
        ]
      : staticWeights.map((weight) => ({
          name: staticName(subset, weight),
          weight: String(weight),
        }));
    for (const entry of entries) {
      if (!pkg.sizes.has(`/files/${entry.name}`)) continue;
      const bytes = await getBytes(`${base}/files/${entry.name}`);
      writeFileSync(resolve(dir, entry.name), bytes);
      files.push({
        file: entry.name,
        subset,
        weight: entry.weight,
        bytes: bytes.length,
      });
    }
  }
  if (!files.some((file) => file.subset === 'latin')) {
    rmSync(dir, { recursive: true, force: true });
    return 'no latin file';
  }

  const licenseText = await (await fetch(`${base}/LICENSE`)).text();
  const licenseFile = license === 'OFL-1.1' ? 'OFL.txt' : 'LICENSE.txt';
  writeFileSync(resolve(dir, licenseFile), licenseText);

  const weightRange: [number, number] =
    useVariable && axisRange
      ? axisRange
      : [Math.min(...staticWeights), Math.max(...staticWeights)];
  const weights = useVariable
    ? Array.from(
        { length: Math.floor((weightRange[1] - weightRange[0]) / 100) + 1 },
        (_, index) => Math.ceil(weightRange[0] / 100) * 100 + index * 100
      ).filter((weight) => weight <= weightRange[1])
    : staticWeights;

  return {
    id,
    family: info.family,
    category,
    license,
    source: `${pkgName}@${pkg.version}`,
    variable: useVariable,
    weightRange,
    weights,
    files,
  };
}

function ranges(records: readonly LibraryRecord[]): Map<Subset, string> {
  // Fontsource's latin and latin-ext ranges are the Google Fonts ones; the core
  // registry already spells them out.
  const core = Object.values(BUNDLED_FONTS_BY_ID).flatMap((font) => font.files);
  const map = new Map<Subset, string>();
  for (const subset of ALL_SUBSETS) {
    const range = core.find((file) => file.subset === subset)?.unicodeRange;
    if (!range) throw new Error(`no ${subset} range in the core registry`);
    map.set(subset, range);
  }
  if (!records.length) throw new Error('no family was built');
  return map;
}

function writeData(records: readonly LibraryRecord[]): void {
  const subsetRanges = ranges(records);
  const lines = [
    '// Generated by `scripts/build-font-library.ts` from `library-list.ts`; do not',
    '// edit by hand. Each family is the unchanged woff2 files of the npm package in',
    '// `source` (latin, plus latin-ext with `--latin-ext`), with its licence',
    '// file beside them in `library/<id>/`.',
    "import type { LibraryFontRecord } from './library-types';",
    '',
    'export const LIBRARY_UNICODE_RANGES = {',
    ...[...subsetRanges].map(
      ([subset, range]) => `  '${subset}': ${JSON.stringify(range)},`
    ),
    '} as const;',
    '',
    'export const LIBRARY_FONT_RECORDS: readonly LibraryFontRecord[] = [',
    ...records.map((record) => {
      const files = record.files
        .map(
          (file) =>
            `{ file: ${JSON.stringify(file.file)}, subset: '${file.subset}', weight: '${file.weight}', bytes: ${file.bytes} }`
        )
        .join(', ');
      return [
        '  {',
        `    id: ${JSON.stringify(record.id)},`,
        `    family: ${JSON.stringify(record.family)},`,
        `    category: '${record.category}',`,
        `    license: '${record.license}',`,
        `    source: ${JSON.stringify(record.source)},`,
        `    variable: ${record.variable},`,
        `    weightRange: [${record.weightRange.join(', ')}],`,
        `    weights: [${record.weights.join(', ')}],`,
        `    files: [${files}],`,
        '  },',
      ].join('\n');
    }),
    '];',
    '',
  ];
  writeFileSync(DATA_FILE, lines.join('\n'));
  spawnSync('bunx', ['biome', 'format', '--write', DATA_FILE], {
    cwd: resolve(HERE, '../../../..'),
    stdio: 'inherit',
  });
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      only: { type: 'string' },
      'latin-ext': { type: 'boolean', default: false },
      update: { type: 'boolean', default: false },
    },
  });
  if (values['latin-ext']) SUBSETS = ALL_SUBSETS;
  PINS = values.update ? new Map() : pinsFromData();
  const only = values.only ? new Set(values.only.split(',')) : undefined;
  const core = new Set(Object.keys(BUNDLED_FONTS_BY_ID));
  mkdirSync(LIBRARY_DIR, { recursive: true });

  const records: LibraryRecord[] = [];
  const seen = new Set<string>();
  let total = 0;
  for (const category of LIBRARY_CATEGORIES) {
    for (const id of LIBRARY_FAMILIES[category]) {
      if (core.has(id) || seen.has(id)) {
        console.warn(`skip ${id}: listed twice or a core face`);
        continue;
      }
      seen.add(id);
      if (only && !only.has(id)) continue;
      const result = await buildFamily(id, category).catch(
        (error: unknown) => `failed: ${String(error)}`
      );
      if (typeof result === 'string') {
        console.warn(`skip ${id}: ${result}`);
        if (existsSync(resolve(LIBRARY_DIR, id))) {
          rmSync(resolve(LIBRARY_DIR, id), { recursive: true, force: true });
        }
        continue;
      }
      const bytes = result.files.reduce((sum, file) => sum + file.bytes, 0);
      total += bytes;
      console.log(
        `${id.padEnd(28)} ${result.variable ? 'variable' : 'static  '} ${String(Math.round(bytes / 1024)).padStart(4)} KB`
      );
      records.push(result);
    }
  }
  if (only) {
    console.log('--only given: library-data.ts left unchanged');
    return;
  }
  writeData(records);
  console.log(
    `${records.length} families, ${(total / 1024 / 1024).toFixed(1)} MB of woff2`
  );
}

await main();

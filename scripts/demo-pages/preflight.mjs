#!/usr/bin/env node
// Checks that the packages the demo build needs are really installed before the
// long build starts. The OpenUI preview (apps/web/src/features/openui) imports
// @openuidev/*; a checkout without them makes the build fail late in Rolldown.
//
//   node scripts/demo-pages/preflight.mjs
//
// CI gets them from `bun install --frozen-lockfile` (bun.lock pins one
// @tanstack/react-table for the whole tree). On a machine without them, either
// install from the lockfile, or build with a throwaway Vite config kept
// OUTSIDE the repository that aliases the package to a stub (docs/demo/HOSTING.md).
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const web = join(root, 'apps/web');
const wanted = Object.keys(JSON.parse(readFileSync(join(web, 'package.json'), 'utf8')).dependencies)
  .filter((n) => n.startsWith('@openuidev/'));

const problems = [];
for (const name of wanted) {
  // Not require.resolve: a package's `exports` may hide its package.json.
  const dir = [join(web, 'node_modules', name), join(root, 'node_modules', name)].find((d) =>
    existsSync(join(d, 'package.json')),
  );
  if (!dir) {
    problems.push(`${name} is not installed`);
    continue;
  }
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const entry = pkg.module ?? pkg.main;
  if (entry && !existsSync(join(dir, entry))) problems.push(`${name}@${pkg.version}: entry ${entry} is missing`);
  if (existsSync(join(dir, 'dist.real'))) problems.push(`${name} is a local stand-in (dist.real exists); not for a published build`);

  // Everything the package imports must resolve from where it really lives
  // (a partial local install has the package but not its @radix-ui, zustand, ...).
  const optional = pkg.peerDependenciesMeta ?? {};
  const needed = [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.peerDependencies ?? {}).filter((d) => !optional[d]?.optional)];
  for (const dep of needed) {
    let at = realpathSync(dir);
    let found = false;
    for (;;) {
      if (existsSync(join(at, 'node_modules', dep, 'package.json'))) { found = true; break; }
      const up = dirname(at);
      if (up === at) break;
      at = up;
    }
    if (!found) problems.push(`${name}: its dependency ${dep} is not installed`);
  }
}

// Two copies of the table library are what broke the earlier local attempt.
const tables = [];
const walk = (nm, depth) => {
  if (!existsSync(nm) || depth > 3) return;
  for (const e of readdirSync(nm, { withFileTypes: true })) {
    if (e.name === '@tanstack' && existsSync(join(nm, e.name, 'react-table', 'package.json'))) {
      tables.push(JSON.parse(readFileSync(join(nm, e.name, 'react-table', 'package.json'), 'utf8')).version);
    }
    if (e.isDirectory() && !e.name.startsWith('.') && e.name !== '@tanstack') {
      const sub = join(nm, e.name);
      walk(e.name.startsWith('@') ? sub : join(sub, 'node_modules'), depth + 1);
    }
  }
};
walk(join(root, 'node_modules'), 0);
if (new Set(tables).size > 1) problems.push(`several @tanstack/react-table versions installed: ${[...new Set(tables)].join(', ')}`);

if (problems.length) {
  console.error('demo preflight failed:\n- ' + problems.join('\n- '));
  process.exit(1);
}
console.log(`demo preflight ok: ${wanted.length} @openuidev packages, @tanstack/react-table ${[...new Set(tables)].join(', ') || 'none'}`);

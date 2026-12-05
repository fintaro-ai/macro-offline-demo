// Entry point for `node --test tests/unit/` (the SPEC's test:unit command).
// Since Node 21 the test runner treats its arguments as glob patterns, so a bare
// directory is run as a single "file" and resolves to this index.js. It loads
// every *.test.mjs next to it. `node --test` without arguments, or with an
// explicit glob, runs the test files directly and never matches this file.
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const files = readdirSync(dir).filter((f) => f.endsWith('.test.mjs')).sort();
for (const file of files) {
  await import(pathToFileURL(join(dir, file)).href);
}

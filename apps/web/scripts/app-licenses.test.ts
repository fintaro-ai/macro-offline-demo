import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { expect, it } from 'vitest';
import { appLicenses } from './app-licenses';

it('ships license texts for bundled dependencies, including workers, beside the unchanged application license', async () => {
  const cache = fileURLToPath(new URL('../../../target/fin13900/', import.meta.url));
  mkdirSync(cache, { recursive: true });
  const root = mkdtempSync(join(cache, 'licenses-'));
  try {
    for (const name of ['main-dependency', 'worker-dependency', 'unused-dependency']) {
      const directory = join(root, 'node_modules', name);
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, 'package.json'), JSON.stringify({ name, version: '1.0.0', main: 'index.js', license: 'MIT' }));
      writeFileSync(join(directory, 'index.js'), 'export const value = Math.random();');
      writeFileSync(join(directory, 'LICENSE'), `License text for ${name}`);
    }
    writeFileSync(join(root, 'index.html'), '<script type="module" src="/main.js"></script>');
    writeFileSync(join(root, 'main.js'), 'import { value } from "main-dependency"; console.log(value, new Worker(new URL("./worker.js", import.meta.url), { type: "module" }));');
    writeFileSync(join(root, 'worker.js'), 'import { value } from "worker-dependency"; postMessage(value);');
    let workerBuilds = 0;
    await build({
      configFile: false,
      root,
      base: '/app/',
      publicDir: false,
      logLevel: 'silent',
      plugins: [appLicenses()],
      worker: {
        plugins: () => [
          {
            name: 'count-worker-builds',
            generateBundle() {
              workerBuilds += 1;
            },
          },
        ],
      },
    });
    expect(workerBuilds).toBe(1);
    expect(existsSync(join(root, 'dist/THIRD-PARTY-LICENSES.md'))).toBe(true);
    const notices = readFileSync(join(root, 'dist/THIRD-PARTY-LICENSES.md'), 'utf8');
    expect(notices).toContain('License text for main-dependency');
    expect(notices).toContain('License text for worker-dependency');
    expect(notices).not.toContain('unused-dependency');
    expect(readFileSync(join(root, 'dist/LICENSE.txt'), 'utf8')).toBe(readFileSync(new URL('../../../LICENSE.txt', import.meta.url), 'utf8'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

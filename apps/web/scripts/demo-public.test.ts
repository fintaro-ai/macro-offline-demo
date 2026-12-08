import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, type PluginOption } from 'vite';
import { afterEach, expect, it, vi } from 'vitest';
import { DEMO_PUBLIC_FOLDERS } from '../src/demo/vite-plugin';
import { createAppViteConfig } from '../vite.base';

const root = fileURLToPath(new URL('..', import.meta.url));
const folders: string[] = [];

afterEach(() => {
  vi.unstubAllEnvs();
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

async function pluginNames(demo: boolean): Promise<string[]> {
  vi.stubEnv('VITE_DEMO_MODE', demo ? 'true' : 'false');
  const config = await createAppViteConfig()({
    command: 'build',
    mode: 'production',
  });
  const names: string[] = [];
  const visit = (option: PluginOption) => {
    if (Array.isArray(option)) option.forEach(visit);
    else if (option && typeof option === 'object' && 'name' in option)
      names.push(option.name);
  };
  visit(config.plugins ?? []);
  return names;
}

it('strips the demo-only public folders from non-demo builds only', async () => {
  expect(await pluginNames(false)).toContain('macro-strip-demo-public');
  expect(await pluginNames(true)).not.toContain('macro-strip-demo-public');
});

// public/demo-gallery holds the demo gallery's screenshots; the web app and
// the native bundles that ship dist must not carry them.
it('writes a non-demo build without public/demo-gallery', async () => {
  vi.stubEnv('VITE_DEMO_MODE', 'false');
  const work = mkdtempSync(join(tmpdir(), 'demo-public-'));
  folders.push(work);
  const publicDir = join(work, 'public');
  for (const folder of DEMO_PUBLIC_FOLDERS) {
    mkdirSync(join(publicDir, folder), { recursive: true });
    writeFileSync(join(publicDir, folder, 'manifest.json'), '{}');
  }
  writeFileSync(join(publicDir, 'kept.txt'), 'kept');
  const entry = join(work, 'entry.ts');
  writeFileSync(entry, 'export const value = 1;\n');
  const outDir = join(work, 'dist');

  const config = await createAppViteConfig()({
    command: 'build',
    mode: 'production',
  });
  const output = config.build?.rolldownOptions?.output;
  if (!output || Array.isArray(output)) throw new Error('unexpected output');
  await build({
    ...config,
    configFile: false,
    root,
    publicDir,
    logLevel: 'silent',
    build: {
      ...config.build,
      outDir,
      emptyOutDir: true,
      rolldownOptions: {
        input: entry,
        preserveEntrySignatures: 'strict',
        output: { ...output, codeSplitting: undefined },
      },
    },
  });

  expect(existsSync(join(outDir, 'kept.txt'))).toBe(true);
  for (const folder of DEMO_PUBLIC_FOLDERS) {
    expect(existsSync(join(outDir, folder))).toBe(false);
  }
}, 120_000);

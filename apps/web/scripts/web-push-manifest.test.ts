import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveConfig } from 'vite';

describe('web app manifest link', () => {
  it('production base rewrites the manifest link and names the png icons', async () => {
    const root = process.cwd();
    const config = await resolveConfig(
      { configFile: resolve(root, 'vite.config.ts') },
      'build'
    );
    // %BASE_URL% in index.html is config.env.BASE_URL, not the slashed config.base.
    const baseUrl = String(config.env.BASE_URL);
    const html = readFileSync(resolve(root, 'index.html'), 'utf8');
    const built = html.replaceAll('%BASE_URL%', baseUrl);
    expect(baseUrl.endsWith('/')).toBe(true);
    expect(built).toContain('href="/app/manifest.json"');
    expect(built).not.toContain('href="/manifest.json"');
    expect(built).not.toContain('href="/appmanifest.json"');

    const manifest = JSON.parse(
      readFileSync(resolve(root, 'public/manifest.json'), 'utf8')
    ) as { icons: { src: string }[] };
    const sources = manifest.icons.map((icon) => icon.src);
    expect(sources).toContain('logo192.png');
    expect(sources).toContain('logo512.png');
    expect(existsSync(resolve(root, 'public/logo192.png'))).toBe(true);
    expect(existsSync(resolve(root, 'public/logo512.png'))).toBe(true);
  });
});

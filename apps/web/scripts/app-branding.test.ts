import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, createServer } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { APP_NAME } from '../src/lib/core/constant/appName';
import { appBranding } from './app-branding';

const CACHE = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url));
const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const HTML = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  .replace('<script type="module" src="/src/index.tsx"></script>', '');

afterEach(() => vi.unstubAllEnvs());

describe.each(['/', '/app/'])('build metadata at %s', (base) => {
  it.each([undefined, 'Upstream label'])(
    'uses the code identity with VITE_APP_NAME=%s',
    async (name) => {
      vi.stubEnv('VITE_APP_NAME', name);
      mkdirSync(CACHE, { recursive: true });
      const root = mkdtempSync(join(CACHE, 'branding-'));
      try {
        writeFileSync(join(root, 'index.html'), HTML);
        await build({
          configFile: false,
          root,
          base,
          publicDir: PUBLIC,
          plugins: [appBranding()],
          logLevel: 'silent',
        });
        const html = readFileSync(join(root, 'dist/index.html'), 'utf8');
        expect(html).toContain(`href="${base}manifest.json"`);
        expect(html).toContain(`<title>${APP_NAME}</title>`);
        expect(html).toContain(`href="${base}branding/macro-favicon.svg"`);
        expect(html).toContain(`src="${base}branding/fintaro-icon.svg"`);
        for (const asset of [
          'macro-favicon.svg',
          'macro-email-logo.png',
          'macro-email-icon.png',
        ]) {
          expect(readFileSync(join(root, 'dist', asset))).toEqual(
            readFileSync(join(root, 'dist/branding', asset))
          );
        }
        const manifest = JSON.parse(
          readFileSync(join(root, 'dist/manifest.json'), 'utf8')
        );
        expect(manifest.name).toBe(APP_NAME);
        expect(manifest.short_name).toBe(APP_NAME);
        expect(
          new URL(manifest.start_url, `https://example.test${base}manifest.json`)
            .pathname
        ).toBe(base);
        expect(manifest.icons).toEqual(
          expect.arrayContaining([
            { src: './branding/logo192.png', sizes: '192x192', type: 'image/png' },
            { src: './branding/logo512.png', sizes: '512x512', type: 'image/png' },
          ])
        );
        for (const icon of manifest.icons) {
          const iconUrl = new URL(
            icon.src,
            `https://example.test${base}manifest.json`
          );
          expect(iconUrl.pathname).toBe(`${base}${icon.src.slice(2)}`);
          expect(readFileSync(join(root, 'dist', icon.src))).toEqual(
            readFileSync(join(PUBLIC, icon.src))
          );
        }
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  );
});

describe.each(['/', '/app/'])('development metadata at %s', (base) => {
  it('serves the manifest below the configured base', async () => {
    mkdirSync(CACHE, { recursive: true });
    const root = mkdtempSync(join(CACHE, 'branding-dev-'));
    const server = await createServer({
      configFile: false,
      root,
      base,
      publicDir: PUBLIC,
      plugins: [appBranding()],
      server: { host: '127.0.0.1', port: 0 },
      logLevel: 'silent',
    });
    try {
      await server.listen();
      const address = server.httpServer?.address();
      if (!address || typeof address === 'string') {
        throw new Error('Expected a listening HTTP server');
      }
      const response = await fetch(
        `http://127.0.0.1:${address.port}${base}manifest.json`
      );
      expect(response.headers.get('content-type')).toBe(
        'application/manifest+json'
      );
      expect((await response.json()).name).toBe(APP_NAME);
    } finally {
      await server.close();
      rmSync(root, { recursive: true, force: true });
    }
  });
});

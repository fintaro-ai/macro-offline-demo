import { existsSync, readFileSync, readdirSync, readlinkSync, realpathSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { normalizePath, type Plugin } from 'vite';

const assetTypes: Record<string, string> = {
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

/** Resolve imported marks and public URLs from the same build-time overrides. */
export function brandingAssets(): Plugin {
  const imports = new Map<string, string>();
  const publicAssets = new Map<string, string>();

  return {
    name: 'branding-assets',
    enforce: 'pre',
    configResolved(config) {
      const directory = process.env.BRANDING_ASSET_DIR?.trim();
      if (!directory) return;

      const override = resolve(config.root, directory);
      const branding = realpathSync(join(config.publicDir, 'branding'));
      for (const name of readdirSync(override, { withFileTypes: true })) {
        if (!name.isFile() || !existsSync(join(branding, name.name))) continue;
        const source = join(override, name.name);
        imports.set(join(branding, name.name), source);
        publicAssets.set(`branding/${name.name}`, source);
      }

      // Keep the public aliases used by older clients and email templates.
      for (const directory of ['', 'dev', 'local']) {
        const path = join(config.publicDir, directory);
        if (!existsSync(path)) continue;
        for (const entry of readdirSync(path, { withFileTypes: true })) {
          if (!entry.isSymbolicLink() || entry.name === 'branding') continue;
          const alias = join(path, entry.name);
          const source = imports.get(resolve(path, readlinkSync(alias)));
          const url = directory ? `${directory}/${entry.name}` : entry.name;
          if (source) publicAssets.set(url, source);
        }
      }
    },
    resolveId(id, importer) {
      if (!importer || !id.startsWith('.')) return;
      const [file, query] = id.split('?', 2);
      const override = imports.get(resolve(importer, '..', file));
      if (override) {
        const path = normalizePath(override);
        return query ? `${path}?${query}` : path;
      }
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = request.url?.split('?', 1)[0];
        if (!url?.startsWith(server.config.base)) return next();
        const source = publicAssets.get(url.slice(server.config.base.length));
        if (!source) return next();
        const contentType = assetTypes[extname(source)];
        if (contentType) response.setHeader('Content-Type', contentType);
        response.end(readFileSync(source));
      });
    },
    generateBundle() {
      for (const [fileName, path] of publicAssets) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(path) });
      }
    },
  };
}

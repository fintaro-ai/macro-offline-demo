import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';

/** Vite's license output covers the main bundle; add its worker dependencies. */
export function appLicenses(): Plugin {
  const workerNotices = new Map<string, string>();
  const workerLicenses: Plugin = {
    name: 'worker-licenses',
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const id of chunk.moduleIds) {
          if (!id.includes('/node_modules/') || id.startsWith('\0')) continue;
          let directory = dirname(id.split('?')[0]);
          while (directory !== dirname(directory)) {
            const manifest = join(directory, 'package.json');
            if (existsSync(manifest)) {
              const metadata = JSON.parse(readFileSync(manifest, 'utf8'));
              if (typeof metadata.name === 'string') {
                const key = `${metadata.name} - ${metadata.version}`;
                const files = readdirSync(directory).filter((file) =>
                  /^(licen[cs]e|copying|notice)([.\-_]|$)/i.test(file)
                );
                const texts = files.map((file) => readFileSync(join(directory, file), 'utf8'));
                workerNotices.set(key, `## ${key} (${metadata.license ?? 'See license text'})\n\n${texts.join('\n\n')}`);
                break;
              }
            }
            directory = dirname(directory);
          }
        }
      }
    },
  };
  return {
    name: 'app-licenses',
    config(config) {
      const workerPlugins = config.worker?.plugins;
      return {
        build: { license: { fileName: 'THIRD-PARTY-LICENSES.md' } },
        worker: {
          plugins: () => [...(workerPlugins?.() ?? []), workerLicenses],
        },
      };
    },
    buildStart() {
      workerNotices.clear();
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const notices = bundle['THIRD-PARTY-LICENSES.md'];
        if (notices?.type !== 'asset' || typeof notices.source !== 'string') {
          this.error('Bundled dependency licenses were not generated');
        }
        notices.source += `\n# Worker dependencies\n\n${[...workerNotices.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, text]) => text).join('\n\n')}`;
        this.emitFile({
          type: 'asset',
          fileName: 'LICENSE.txt',
          source: readFileSync(new URL('../../../LICENSE.txt', import.meta.url), 'utf8'),
        });
      },
    },
  };
}

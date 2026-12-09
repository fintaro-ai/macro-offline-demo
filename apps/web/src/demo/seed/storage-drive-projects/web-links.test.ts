/**
 * The Drive's web links: files of the type `url` in the Sales DACH folder,
 * with bytes that point at a public page, in both languages.
 *
 *   bunx vitest run --project demo src/demo/seed/storage-drive-projects
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { findSoupEntity } from '../../graphql/soup/engine';
import { loadDemoDomains } from '../../handlers';
import { assetBlob } from '../../handlers/documents-editors/files/assets';
import { handleDemoRequest } from '../../runtime/router';
import { setDemoStore } from '../../store/current';
import { loadHooks } from '../../store/hooks';
import { ids } from '../../store/ids';
import { DemoStore } from '../../store/store';
import { loadDemoSeeds, seedWorld } from '..';
import { DRIVE_FOLDERS, DRIVE_ITEMS } from './catalog';
import {
  internetShortcut,
  parseInternetShortcut,
  WEB_LINK_FILE_TYPE,
  WEB_LINK_TARGETS,
} from './web-links';

const LINK_ITEMS = DRIVE_ITEMS.filter(
  (item) => item.fileType === WEB_LINK_FILE_TYPE
);

/** jsdom's Blob has no `text()`, and node's Response does not know it. */
function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe('web link files', () => {
  it('read a shortcut back to its address', () => {
    const url = 'https://macro.com/';
    expect(parseInternetShortcut(internetShortcut(url))?.href).toBe(url);
    expect(
      parseInternetShortcut(
        '[InternetShortcut]\nurl = https://docs.macro.com/\n'
      )?.hostname
    ).toBe('docs.macro.com');
  });

  it('open only web pages', () => {
    for (const text of [
      '',
      '[InternetShortcut]\n',
      '[InternetShortcut]\nURL=javascript:alert(1)\n',
      '[InternetShortcut]\nURL=file:///etc/passwd\n',
      '[InternetShortcut]\nURL=data:text/html,x\n',
      '[InternetShortcut]\nURL=not a url\n',
    ]) {
      expect(parseInternetShortcut(text)).toBeUndefined();
    }
  });

  it('are Drive items of the Sales DACH folder, one target each', () => {
    expect(LINK_ITEMS.length).toBeGreaterThanOrEqual(2);
    expect(LINK_ITEMS.map((item) => item.key).sort()).toEqual(
      Object.keys(WEB_LINK_TARGETS).sort()
    );
    const sales = DRIVE_FOLDERS.find((folder) => folder.key === 'vertrieb');
    expect(sales?.name).toEqual({ de: 'Vertrieb DACH', en: 'Sales DACH' });
    for (const item of LINK_ITEMS) {
      expect(item.folder).toBe('vertrieb');
      expect(item.trashed).toBeUndefined();
      const target = new URL(WEB_LINK_TARGETS[item.key]!);
      expect(target.protocol).toBe('https:');
      // The name carries the domain, so the row shows where it leads.
      expect(item.name.de).toContain(target.hostname);
      expect(item.name.en).toContain(target.hostname);
    }
  });
});

describe.each(['de', 'en'] as const)(
  'web links in the Drive (%s)',
  (locale) => {
    let store: DemoStore;

    beforeAll(async () => {
      for (const failures of await Promise.all([
        loadDemoSeeds(),
        loadDemoDomains(),
      ])) {
        expect(failures).toEqual([]);
      }
      store = new DemoStore(locale);
      const world = seedWorld(locale, new Date());
      await store.load({
        locale,
        version: world.version,
        seed: () => world,
        hooks: loadHooks(),
      });
      setDemoStore(store);
    }, 120_000);

    it.each(LINK_ITEMS.map((item) => item.key))(
      '%s is a url file whose bytes name its target',
      async (key) => {
        const id = ids.uuid(`doc:${key}`);
        const entity = findSoupEntity(
          { entityType: 'DOCUMENT', entityId: id },
          {
            store,
            viewerId: store.session.userId ?? '',
            locale,
            now: new Date(),
            operationName: undefined,
          }
        );
        expect(entity?.fileType).toBe(WEB_LINK_FILE_TYPE);
        expect(entity?.projectId).toBe(ids.uuid('drive-folder:vertrieb'));
        const response = await handleDemoRequest(
          new Request(`https://demo.invalid/dss/documents/${id}`)
        );
        expect(response.status).toBe(200);

        const blob = await assetBlob(key, locale, '');
        expect(blob).toBeDefined();
        const text = await readBlob(blob as Blob);
        expect(parseInternetShortcut(text)?.href).toBe(WEB_LINK_TARGETS[key]);
      }
    );
  }
);

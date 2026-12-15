import { IDBFactory } from 'fake-indexeddb';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import {
  clearStorageExcept,
  installStorageScope,
  isLaneStorageName,
  laneStoragePrefix,
  type StorageScopeGlobals,
} from './storage-scope';

const PREFIX = 'lane:team-a:';

/** A fresh window per test: the scope patches its prototypes. */
function page() {
  const dom = new JSDOM('', { url: 'https://example.test/demo/team-a/' });
  const { window } = dom;
  const globals: StorageScopeGlobals = {
    Storage: window.Storage,
    StorageEvent: window.StorageEvent,
    Document: window.Document,
    document: window.document,
    addEventListener: (type, listener, options) =>
      window.addEventListener(type, listener, options),
    dispatchEvent: (event) => window.dispatchEvent(event),
    IDBFactory: class extends IDBFactory {},
    BroadcastChannel: class extends BroadcastChannel {},
  };
  return { window, globals };
}

function storedKeys(storage: Storage): string[] {
  return Object.keys(storage).sort();
}

describe('lane names', () => {
  it('prefixes a valid lane and refuses anything else', () => {
    expect(laneStoragePrefix('team-a')).toBe('lane:team-a:');
    expect(() => laneStoragePrefix('Team A')).toThrow(/lane name/);
    expect(() => laneStoragePrefix('../root')).toThrow(/lane name/);
    expect(isLaneStorageName('lane:team-a:macro-demo:meta')).toBe(true);
    expect(isLaneStorageName('macro-demo:meta')).toBe(false);
  });
});

describe('a lane build', () => {
  it('keeps its keys under the prefix and sees only its own', () => {
    const { window, globals } = page();
    window.localStorage.setItem('macro-demo:meta', 'root');
    window.localStorage.setItem('lane:other:macro-demo:meta', 'other');

    installStorageScope(globals, PREFIX);
    const storage = window.localStorage;
    storage.setItem('macro-demo:meta', 'lane');
    storage.setItem('macro:login', 'true');

    expect(storage.getItem('macro-demo:meta')).toBe('lane');
    expect(storage.length).toBe(2);
    expect([storage.key(0), storage.key(1)].sort()).toEqual([
      'macro-demo:meta',
      'macro:login',
    ]);
    expect(storage.key(2)).toBeNull();
    expect(storedKeys(storage)).toEqual([
      'lane:other:macro-demo:meta',
      'lane:team-a:macro-demo:meta',
      'lane:team-a:macro:login',
      'macro-demo:meta',
    ]);
  });

  it('clears only its own keys, in localStorage and sessionStorage', () => {
    const { window, globals } = page();
    window.localStorage.setItem('macro-demo:meta', 'root');
    window.sessionStorage.setItem('tab', 'root');

    installStorageScope(globals, PREFIX);
    window.localStorage.setItem('macro-demo:meta', 'lane');
    window.sessionStorage.setItem('tab', 'lane');
    window.localStorage.clear();
    window.sessionStorage.removeItem('tab');

    expect(window.localStorage.length).toBe(0);
    expect(storedKeys(window.localStorage)).toEqual(['macro-demo:meta']);
    expect(storedKeys(window.sessionStorage)).toEqual(['tab']);
  });

  it('runs the demo reset helper over its own keys alone', () => {
    const { window, globals } = page();
    window.localStorage.setItem('graphql-cache:scope', 'root');

    installStorageScope(globals, PREFIX);
    window.localStorage.setItem('graphql-cache:scope', 'lane');
    window.localStorage.setItem('macro-demo:meta', 'lane');
    clearStorageExcept(window.localStorage, (key) =>
      key.startsWith('macro-demo:')
    );

    expect(storedKeys(window.localStorage)).toEqual([
      'graphql-cache:scope',
      'lane:team-a:macro-demo:meta',
    ]);
  });

  it('passes on its own storage events without the prefix and drops the rest', () => {
    const { window, globals } = page();
    installStorageScope(globals, PREFIX);
    const heard: (string | null)[] = [];
    window.addEventListener('storage', (event) => heard.push(event.key));

    // The page's own event (the login hint) is untrusted and passes as is.
    window.dispatchEvent(
      new window.StorageEvent('storage', { key: 'macro:login' })
    );

    expect(heard).toEqual(['macro:login']);
  });

  it('opens, lists and deletes IndexedDB databases under the prefix', async () => {
    const { globals } = page();
    const Factory = globals.IDBFactory;
    if (!Factory) throw new Error('the test page has IndexedDB');
    const factory = new Factory();
    const opened = (request: IDBOpenDBRequest) =>
      new Promise<void>((resolve) => {
        request.onsuccess = () => {
          request.result.close();
          resolve();
        };
      });
    await opened(factory.open('macro-demo'));

    installStorageScope(globals, PREFIX);
    await opened(factory.open('macro-demo', 1));

    expect(await factory.databases()).toEqual([
      { name: 'macro-demo', version: 1 },
    ]);
    await new Promise((resolve) => {
      factory.deleteDatabase('macro-demo').onsuccess = resolve;
    });
    expect(await factory.databases()).toEqual([]);
    // The root demo's database of the same name is still there.
    const all = await IDBFactory.prototype.databases.call(factory);
    expect(all.map((database) => database.name)).toEqual(['macro-demo']);
  });

  it('names its broadcast channels under the prefix', () => {
    const { globals } = page();
    installStorageScope(globals, PREFIX);
    const Channel = globals.BroadcastChannel;
    if (!Channel) throw new Error('the test page has BroadcastChannel');

    const channel = new Channel('macro-demo:world');

    expect(channel.name).toBe('macro-demo:world');
    channel.close();
  });

  it('keeps its cookies apart from the root demo’s', () => {
    const { window, globals } = page();
    window.document.cookie = 'login=true; path=/';

    installStorageScope(globals, PREFIX);
    expect(window.document.cookie).toBe('');
    window.document.cookie = 'login=false; path=/';

    expect(window.document.cookie).toBe('login=false');
  });

  it('runs as serialized into the page, using nothing outside its body', () => {
    const { window, globals } = page();
    const run = new Function(
      'window',
      `(${installStorageScope.toString()})(window, ${JSON.stringify(PREFIX)});`
    );

    run(globals);
    window.localStorage.setItem('macro-demo:meta', 'lane');

    expect(storedKeys(window.localStorage)).toEqual([
      'lane:team-a:macro-demo:meta',
    ]);
  });
});

describe('the root build', () => {
  it('resets without touching any lane’s keys', () => {
    const { window } = page();
    window.localStorage.setItem('graphql-cache:scope', 'root');
    window.localStorage.setItem('macro-demo:meta', 'root');
    window.localStorage.setItem('lane:team-a:graphql-cache:scope', 'lane');

    clearStorageExcept(window.localStorage, (key) =>
      key.startsWith('macro-demo:')
    );

    expect(storedKeys(window.localStorage)).toEqual([
      'lane:team-a:graphql-cache:scope',
      'macro-demo:meta',
    ]);
  });
});

describe('the page of a lane build', () => {
  it('runs the scope first in <head>, and only for a valid lane', async () => {
    const { demoHtml, storageScopeScript } = await import('../vite-plugin');
    const [plugin] = demoHtml({
      contentSecurityPolicy: false,
      storageScope: 'team-a',
    });
    const transform = plugin?.transformIndexHtml;
    if (
      !transform ||
      typeof transform === 'function' ||
      !('handler' in transform)
    )
      throw new Error('the demo page plugin transforms index.html');
    const html = String(
      await Reflect.apply(transform.handler, undefined, [
        '<head><meta charset="utf-8" /><script>boot()</script></head>',
      ])
    );

    expect(html.indexOf('data-demo-storage-scope')).toBeLessThan(
      html.indexOf('boot()')
    );
    expect(html).toContain('"lane:team-a:"');
    expect(() => storageScopeScript('Team A')).toThrow(/lane name/);
  });
});

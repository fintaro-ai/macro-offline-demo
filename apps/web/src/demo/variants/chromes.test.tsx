/**
 * The window chrome map: only windows-layout kits name a chrome, the
 * scaffold's anchor is there, and a window draws the default title bar until
 * a kit's own has loaded, then the kit's.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it } from 'vitest';
import { CHROMES, chromeLoaderOf } from './chromes';
import {
  FloatChrome,
  type FloatChromeProps,
  type KitChromeModule,
  kitChrome,
} from './kit/float/float-chrome';
import { SHELLS } from './shells';

afterEach(cleanup);

const PROPS: FloatChromeProps = {
  title: 'Mail',
  state: 'normal',
  active: true,
  canClose: true,
  onMinimize: () => undefined,
  onToggleMaximize: () => undefined,
  onClose: () => undefined,
};

function OwnChrome(props: FloatChromeProps) {
  return <div data-testid="own-chrome">{props.title}</div>;
}

describe('the window chrome map', () => {
  it('names only kits with a windows layout', () => {
    const windowKits = new Set(
      Object.values(SHELLS)
        .filter((shell) => shell.layout === 'windows')
        .map((shell) => shell.kit)
    );
    for (const kit of Object.keys(CHROMES)) expect(windowKits).toContain(kit);
  });

  it('keeps the anchor the scaffold writes above', () => {
    const source = readFileSync(join(__dirname, 'chromes.ts'), 'utf8');
    expect(source).toContain('// new-ui-kit: chromes');
  });

  it('has no chrome for an unknown kit or an inherited key', () => {
    expect(chromeLoaderOf(undefined)).toBeUndefined();
    expect(chromeLoaderOf('no-such-kit')).toBeUndefined();
    expect(chromeLoaderOf('toString')).toBeUndefined();
  });
});

describe('kitChrome', () => {
  it('is the default title bar for a kit without its own', () => {
    expect(kitChrome(undefined)).toBe(FloatChrome);
  });

  it('starts loading the kit chrome when called, before any window draws', async () => {
    let loads = 0;
    const Chrome = kitChrome(() => {
      loads += 1;
      return Promise.resolve({ default: OwnChrome });
    });
    expect(loads).toBe(1);
    await Promise.resolve();
    render(() => <Chrome {...PROPS} />);
    expect(loads).toBe(1);
    expect((await screen.findByTestId('own-chrome')).textContent).toBe('Mail');
  });

  it('draws the default until the kit chrome has loaded, then the kit chrome', async () => {
    let resolve: (module: KitChromeModule) => void = () => undefined;
    const loading = new Promise<KitChromeModule>((done) => {
      resolve = done;
    });
    const Chrome = kitChrome(() => loading);
    const { container } = render(() => <Chrome {...PROPS} />);
    expect(container.querySelector('[data-kit-float-title]')).not.toBeNull();
    resolve({ default: OwnChrome });
    expect((await screen.findByTestId('own-chrome')).textContent).toBe('Mail');
    expect(container.querySelector('[data-kit-float-title]')).toBeNull();
  });
});

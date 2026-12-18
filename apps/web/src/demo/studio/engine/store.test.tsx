import { render, waitFor } from '@solidjs/testing-library';
import {
  darkModeTheme,
  lightModeTheme,
  userThemes,
} from '@theme/signals/themeSignals';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { holdCarriedKit } from '../../url-state/carry';
import { brandThemeId } from './app-theme';
import { completeKit } from './derive';
import { brandAppName } from './identity';
import { ORIGINAL_KIT_ID } from './original';
import { readBootSnapshot } from './persistence';
import { type BrandStudio, BrandStudioProvider, useBrandStudio } from './store';

const KIRA = completeKit({
  schema: 'macro-demo-brandkit/1',
  id: 'kira-editorial',
  name: 'Kira · Vorschlag A',
  appName: 'Kira',
  status: 'proposal',
  logos: {},
  colors: { primary: '#2f3e46', accent: '#b5835a' },
  typography: {
    heading: {
      family: 'Newsreader',
      source: 'bundled',
      fileIds: ['newsreader'],
    },
    body: { family: 'Inter Variable', source: 'bundled', fileIds: ['inter'] },
    mono: {
      family: 'JetBrains Mono',
      source: 'bundled',
      fileIds: ['jetbrains-mono'],
    },
  },
  shape: { radius: 6, density: 'default' },
  createdAt: '2026-11-29T00:00:00.000Z',
  updatedAt: '2026-11-29T00:00:00.000Z',
});

const FINTARO = completeKit({
  ...KIRA,
  id: 'fintaro-workspace',
  name: 'Fintaro Workspace',
  appName: 'Fintaro',
  status: 'approved',
  colors: { primary: '#192a6e', accent: '#99ceeb', secondary: '#4360b4' },
  themes: undefined,
});

function mountStudio(): Promise<BrandStudio> {
  let studio: BrandStudio | undefined;
  function Probe() {
    studio = useBrandStudio();
    return null;
  }
  render(() => (
    <BrandStudioProvider
      presets={async () => [KIRA, FINTARO]}
      defaultKit={KIRA}
    >
      <Probe />
    </BrandStudioProvider>
  ));
  return waitFor(() => {
    if (studio?.state.status !== 'ready') throw new Error('loading');
    return studio;
  });
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  document.head
    .querySelectorAll('#brand-kit-style')
    .forEach((style) => style.remove());
});

describe('BrandStudioProvider', () => {
  it('starts with the default kit and applies it to the app', async () => {
    const studio = await mountStudio();
    expect(studio.kits().map((kit) => kit.id)).toEqual([
      ORIGINAL_KIT_ID,
      'kira-editorial',
      'fintaro-workspace',
    ]);
    expect(studio.activeKit().id).toBe('kira-editorial');
    expect(brandAppName()).toBe('Kira');
    expect(lightModeTheme()).toBe(brandThemeId('kira-editorial', 'light'));
    expect(darkModeTheme()).toBe(brandThemeId('kira-editorial', 'dark'));
    expect(userThemes().map((theme) => theme.id)).toEqual(
      expect.arrayContaining([
        brandThemeId('kira-editorial', 'light'),
        brandThemeId('fintaro-workspace', 'dark'),
      ])
    );
  });

  it('switches kits and remembers the choice for the next boot', async () => {
    const studio = await mountStudio();
    studio.activate('fintaro-workspace');
    expect(brandAppName()).toBe('Fintaro');
    expect(document.documentElement.dataset.brandKit).toBe('fintaro-workspace');
    const snapshot = readBootSnapshot();
    expect(snapshot?.kind === 'kit' && snapshot.kit.id).toBe(
      'fintaro-workspace'
    );

    studio.restoreOriginal();
    expect(brandAppName()).toBeUndefined();
    expect(lightModeTheme()).toBe('Macro Light');
    expect(readBootSnapshot()).toEqual({
      kind: 'original',
      kitId: ORIGINAL_KIT_ID,
    });
  });

  it('edits a preset as a copy and resets it', async () => {
    const studio = await mountStudio();
    studio.update('kira-editorial', (kit) => ({
      ...kit,
      appName: 'Kira Studio',
    }));
    expect(studio.isEdited('kira-editorial')).toBe(true);
    expect(brandAppName()).toBe('Kira Studio');

    studio.reset('kira-editorial');
    expect(studio.isEdited('kira-editorial')).toBe(false);
    expect(studio.activeKit().appName).toBe('Kira');
    expect(brandAppName()).toBe('Kira');
  });

  it('creates, imports and deletes custom kits', async () => {
    const studio = await mountStudio();
    const copy = studio.create({
      from: 'fintaro-workspace',
      name: 'Fintaro Süd',
    });
    expect(copy.id).toMatch(/^fintaro-sud-[0-9a-f]{8}$/);
    expect(studio.kit(copy.id)?.status).toBe('custom');

    const imported = studio.importJson(JSON.stringify(FINTARO), {
      activate: true,
    });
    expect(imported.isOk()).toBe(true);
    const importedId = imported._unsafeUnwrap()[0]?.id ?? '';
    expect(importedId).not.toBe('fintaro-workspace');
    expect(studio.activeKit().id).toBe(importedId);

    studio.remove(importedId);
    expect(studio.kit(importedId)).toBeUndefined();
    expect(studio.activeKit().id).toBe('kira-editorial');
    expect(
      userThemes().some(
        (theme) => theme.id === brandThemeId(importedId, 'light')
      )
    ).toBe(false);

    expect(studio.importJson('{"schema":"nope"}').isErr()).toBe(true);
  });

  it("imports and applies a kit a link's state code carried, once", async () => {
    const carried = completeKit({
      ...FINTARO,
      id: 'fintaro-workspace',
      name: 'Fintaro edited',
      updatedAt: '2030-01-01T00:00:00.000Z',
    });
    holdCarriedKit(carried);
    localStorage.setItem('macro-demo:brand-request', 'fintaro-workspace');
    const studio = await mountStudio();
    // The preset's id is taken, so the edit comes in as its own kit.
    const active = studio.activeKit();
    expect(active.name).toBe('Fintaro edited');
    expect(active.id).not.toBe('fintaro-workspace');
    expect(studio.kit('fintaro-workspace')?.name).toBe('Fintaro Workspace');
    expect(localStorage.getItem('macro-demo:brand-request')).toBeNull();
    const count = studio.kits().length;

    // The same kit again finds the imported one instead of adding a copy.
    holdCarriedKit({ ...carried, id: active.id });
    const again = await mountStudio();
    expect(again.kits()).toHaveLength(count);
    expect(again.activeKit().id).toBe(active.id);
  });
});

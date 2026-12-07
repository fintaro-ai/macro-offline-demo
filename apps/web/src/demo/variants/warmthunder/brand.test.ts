import { describe, expect, it } from 'vitest';
import { originalMacroKit } from '../../studio/engine/original';
import type { BrandKit } from '../../studio/engine/types';
import { loadPreset } from '../../studio/presets';
import { brandStyle, warmthunderAssistant, warmthunderBrand } from './brand';
import { WINDOWS } from './catalog';
import { PROCESS_STEPS, shownProcessSteps } from './process';

async function preset(id: string): Promise<BrandKit> {
  const kit = await loadPreset(id);
  if (!kit) throw new Error(`missing preset ${id}`);
  return kit;
}

describe('warmthunderBrand', () => {
  it('lends nothing under Original Macro, so Warmthunder keeps its own look', () => {
    expect(warmthunderBrand(originalMacroKit(), 'light')).toBeUndefined();
    expect(warmthunderBrand(undefined, 'dark')).toBeUndefined();
    expect(brandStyle(undefined, '#327B82')).toEqual({ '--accent': '#327B82' });
  });

  it('takes the Kira kit’s lead colour, its ink and fonts per mode', async () => {
    const kira = await preset('kira');
    const light = warmthunderBrand(kira, 'light');
    const dark = warmthunderBrand(kira, 'dark');

    expect(light).toMatchObject({
      kitId: 'kira',
      appName: kira.appName,
      accent: kira.themes.light.primary,
      onAccent: kira.themes.light.onPrimary,
    });
    expect(dark?.accent).toBe(kira.themes.dark.primary);
    expect(light?.bodyFont).toContain(kira.typography.body.family);
    expect(light?.headingFont).toContain(kira.typography.heading.family);
  });

  it('turns the brand into the shell’s custom properties', async () => {
    const fintaro = await preset('fintaro-workspace');
    const brand = warmthunderBrand(fintaro, 'light');
    const style = brandStyle(brand, '#327B82');

    expect(style['--accent']).toBe(fintaro.themes.light.primary);
    expect(style['--accent-ink']).toBe(fintaro.themes.light.onPrimary);
    expect(style['--wt-font-body']).toBe(brand?.bodyFont);
    expect(style['--wt-font-heading']).toBe(brand?.headingFont);
  });
});

describe('warmthunderAssistant', () => {
  it('is Kira under every Kira kit', () => {
    for (const id of [
      'kira',
      'kira-editorial',
      'kira-sculptural',
      'kira-bento',
    ]) {
      expect(warmthunderAssistant(id).name).toBe('Kira');
    }
  });

  it('is Fintaro under the Fintaro kits and under Original Macro', () => {
    expect(warmthunderAssistant('fintaro-workspace').name).toBe('Fintaro');
    expect(warmthunderAssistant('fintaro-website').name).toBe('Fintaro');
    expect(warmthunderAssistant(originalMacroKit().id).name).toBe('Fintaro');
    expect(warmthunderAssistant(undefined).name).toBe('Fintaro');
  });

  it('is always declared an AI', () => {
    expect(warmthunderAssistant('kira').declaredAi).toBe(true);
    expect(warmthunderAssistant('fintaro-workspace').declaredAi).toBe(true);
  });
});

describe('the business process', () => {
  it('runs from the booking to the contract', () => {
    expect(PROCESS_STEPS.map((step) => step.id)).toEqual([
      'book',
      'write',
      'offer',
      'contract',
    ]);
  });

  it('opens every step in one of the kit’s live windows', () => {
    for (const step of PROCESS_STEPS) {
      const window = WINDOWS.find((def) => def.id === step.windowId);
      expect(window?.kind, step.id).toBe('live');
      expect(step.route.startsWith('/'), step.id).toBe(true);
    }
  });

  it('leaves out a step whose screen the demo hides', () => {
    const steps = shownProcessSteps((route) => route !== '/contracts');
    expect(steps.map((step) => step.id)).toEqual(['book', 'write', 'offer']);
  });
});

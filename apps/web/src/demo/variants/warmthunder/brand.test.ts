import { describe, expect, it } from 'vitest';
import { originalMacroKit } from '../../studio/engine/original';
import type { BrandKit } from '../../studio/engine/types';
import { loadPreset } from '../../studio/presets';
import { brandStyle, warmthunderAssistant, warmthunderBrand } from './brand';
import { isLive } from './catalog';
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
    expect(brandStyle(undefined, '#327B82')).toEqual({
      '--accent': '#327B82',
      '--kit-accent': '#327B82',
      '--kit-highlight': '#327B82',
    });
    expect(brandStyle(undefined, '#327B82', 17)['--kit-radius']).toBe('17px');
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
    // The kit-wide tokens the floating frame copies onto its windows.
    expect(style['--kit-accent']).toBe(fintaro.themes.light.primary);
    expect(style['--kit-on-accent']).toBe(fintaro.themes.light.onPrimary);
    expect(style['--kit-font-body']).toBe(brand?.bodyFont);
  });

  it('shows the brand’s accent as the highlight, and its focus colour for rings', async () => {
    const kira = await preset('kira');
    const fintaro = await preset('fintaro-workspace');
    // Kira's light primary is ink-dark: the visible colour is its gold accent.
    const light = brandStyle(warmthunderBrand(kira, 'light'), '#327B82');
    expect(light['--kit-accent']).toBe(kira.themes.light.primary);
    expect(light['--kit-highlight']).toBe(kira.themes.light.accent);
    expect(light['--kit-on-highlight']).toBe(kira.themes.light.onAccent);
    expect(light['--kit-focus']).toBe(kira.themes.light.focus);
    const dark = brandStyle(warmthunderBrand(fintaro, 'dark'), '#327B82');
    expect(dark['--kit-highlight']).toBe(fintaro.themes.dark.accent);
    // Under Original Macro the kit's own accent is its highlight; the ring stays ink.
    const own = brandStyle(undefined, '#327B82');
    expect(own['--kit-highlight']).toBe('#327B82');
    expect(own).not.toHaveProperty('--kit-focus');
  });

  it('never dresses Kira in another brand’s colours', async () => {
    const kira = await preset('kira');
    const fintaro = await preset('fintaro-workspace');
    const style = brandStyle(warmthunderBrand(kira, 'light'), '#327B82');
    expect(style['--kit-accent']).toBe(kira.themes.light.primary);
    expect(style['--kit-accent']).not.toBe(fintaro.themes.light.primary);
    expect(warmthunderAssistant(kira.id).name).toBe('Kira');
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

  it('is Fintaro under the Fintaro kits and Macro otherwise', () => {
    expect(warmthunderAssistant('fintaro-workspace').name).toBe('Fintaro');
    expect(warmthunderAssistant('fintaro-website').name).toBe('Fintaro');
    expect(warmthunderAssistant(originalMacroKit().id).name).toBe('Macro');
    expect(warmthunderAssistant(undefined).name).toBe('Macro');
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

  it('opens every step in one of Macro’s modules, a live tab', () => {
    for (const step of PROCESS_STEPS) {
      expect(isLive(step.module), step.id).toBe(true);
      expect(step.route.startsWith('/'), step.id).toBe(true);
    }
  });

  it('leaves out a step whose screen the demo hides', () => {
    const steps = shownProcessSteps((route) => route !== '/contracts');
    expect(steps.map((step) => step.id)).toEqual(['book', 'write', 'offer']);
  });
});

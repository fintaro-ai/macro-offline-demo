import { describe, expect, it } from 'vitest';
import { tourChapterId } from '../agent/runtime/tour-link';
import { brandRequestId } from '../studio/engine/brand-request';
import { ORIGINAL_KIT_ID } from '../studio/engine/original';
import { ORIGINAL_CHOICE } from './choice';
import { DEMO_LINK_PRESETS, demoLink } from './link';

const HREF = 'https://example.test/demo/?demo-tools#/mail/123';

describe('demoLink', () => {
  it('is the choice link without anything else', () => {
    expect(demoLink(HREF, ORIGINAL_CHOICE)).toBe(
      'https://example.test/demo/?demo-preset=original&demo-clean'
    );
  });

  it('carries brand, start, language, page and agent', () => {
    const link = demoLink(HREF, ORIGINAL_CHOICE, {
      brand: 'kira',
      start: 'onboarding',
      language: 'fr',
      tour: 'demo-anpassen',
      route: '/mail',
    });
    expect(link).toBe(
      'https://example.test/demo/?demo-preset=original&demo-brand=kira&demo-start=onboarding&demo-locale=fr&demo-tour=demo-anpassen#/mail'
    );
  });

  it('carries the agent speed with a tour, and only then', () => {
    expect(
      demoLink(HREF, ORIGINAL_CHOICE, { tour: 'tastatur', tourSpeed: 'slow' })
    ).toBe(
      'https://example.test/demo/?demo-preset=original&demo-tour=tastatur&demo-tour-speed=slow'
    );
    expect(
      demoLink(HREF, ORIGINAL_CHOICE, { tourSpeed: 'fast' })
    ).not.toContain('demo-tour-speed');
  });

  it('carries the colour mode', () => {
    expect(demoLink(HREF, ORIGINAL_CHOICE, { theme: 'dark' })).toBe(
      'https://example.test/demo/?demo-preset=original&demo-clean&demo-theme=dark'
    );
  });

  it('builds the Kira onboarding link that starts everything on load', () => {
    const preset = DEMO_LINK_PRESETS.find(
      (entry) => entry.id === 'kira-onboarding-light'
    );
    expect(preset).toBeDefined();
    expect(demoLink(HREF, ORIGINAL_CHOICE, preset?.options)).toBe(
      'https://example.test/demo/?demo-preset=original&demo-brand=kira&demo-start=onboarding&demo-locale=de&demo-theme=light&demo-tour=onboarding'
    );
  });

  it('names the whole tour without a value and keeps the controls for it', () => {
    const link = demoLink(HREF, ORIGINAL_CHOICE, { tour: 'tour' });
    expect(link).toContain('&demo-tour');
    expect(link).not.toContain('demo-clean');
  });
});

describe('link values', () => {
  it('reads a kit id and the names of Original Macro', () => {
    expect(brandRequestId('KIRA')).toBe('kira');
    expect(brandRequestId('macro')).toBe(ORIGINAL_KIT_ID);
    expect(brandRequestId('original')).toBe(ORIGINAL_KIT_ID);
    expect(brandRequestId('')).toBeUndefined();
    expect(brandRequestId('../x')).toBeUndefined();
  });

  it('reads a chapter id, or the whole tour', () => {
    expect(tourChapterId('tastatur')).toBe('tastatur');
    expect(tourChapterId('')).toBeUndefined();
    expect(tourChapterId('tour')).toBeUndefined();
    expect(tourChapterId('a b')).toBeUndefined();
  });
});

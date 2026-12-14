import { describe, expect, it } from 'vitest';
import { tourChapterId } from '../agent/runtime/tour-link';
import { brandRequestId } from '../studio/engine/brand-request';
import { ORIGINAL_KIT_ID } from '../studio/engine/original';
import { ORIGINAL_CHOICE } from './choice';
import { DEMO_LINK_PRESETS, demoLink, presetLink } from './link';
import { DEMO_PRESETS } from './presets';

const HREF = 'https://example.test/demo/?demo-tools#/mail/123';
const KIRA_ONBOARDING_LINK =
  'https://example.test/demo/?demo-preset=original&demo-brand=kira&demo-start=onboarding&demo-locale=de&demo-theme=light&demo-tour=onboarding';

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

  it('turns the demo tools on for the team link and shows the controls', () => {
    const team = demoLink(HREF, ORIGINAL_CHOICE, { tools: true });
    expect(team).toBe(
      'https://example.test/demo/?demo-preset=original&demo-tools'
    );
    expect(team).not.toContain('demo-clean');
    // The public link stays plain
    expect(demoLink(HREF, ORIGINAL_CHOICE)).not.toContain('demo-tools');
  });

  it('leaves the tools to a tour, which turns them on itself', () => {
    const link = demoLink(HREF, ORIGINAL_CHOICE, {
      tools: true,
      tour: 'tastatur',
    });
    expect(link).toBe(
      'https://example.test/demo/?demo-preset=original&demo-tour=tastatur'
    );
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
    if (!preset) throw new Error('missing preset');
    expect(presetLink(HREF, preset)).toBe(KIRA_ONBOARDING_LINK);
  });

  it('opens the native Finance route with the Finance kit and no tour', () => {
    const preset = DEMO_LINK_PRESETS.find((p) => p.id === 'fintaro-finance');
    if (!preset) throw new Error('missing Finance preset');
    const url = new URL(presetLink(HREF, preset));
    expect(url.hash).toBe('#/finance');
    expect(url.searchParams.get('demo-brand')).toBe('fintaro-finance');
    expect(url.searchParams.get('demo-start')).toBe('signed-in');
    expect(url.searchParams.get('workspace-shell')).toBe('off');
    expect(url.searchParams.has('demo-tour')).toBe(false);
  });

  it('builds the whole-process links of Kira and Fintaro, signed in', () => {
    const links = ['kira', 'fintaro-workspace'].map((brand) => {
      const preset = DEMO_LINK_PRESETS.find(
        (entry) =>
          entry.options.brand === brand &&
          entry.options.tour === 'gesamter-ablauf'
      );
      if (!preset) throw new Error(`missing whole-process preset of ${brand}`);
      return presetLink(HREF, preset);
    });
    expect(links).toEqual([
      'https://example.test/demo/?demo-preset=original&demo-brand=kira&demo-start=signed-in&demo-locale=de&demo-theme=light&demo-tour=gesamter-ablauf',
      'https://example.test/demo/?demo-preset=original&demo-brand=fintaro-workspace&demo-start=signed-in&demo-locale=de&demo-theme=light&demo-tour=gesamter-ablauf',
    ]);
  });

  it("keeps a ready-made link whatever parts the presenter's choice hides", () => {
    const preset = DEMO_LINK_PRESETS.find(
      (entry) => entry.id === 'kira-onboarding-light'
    );
    if (!preset) throw new Error('missing preset');
    const minimal = DEMO_PRESETS.find((entry) => entry.id === 'minimal');
    if (!minimal) throw new Error('missing minimal preset');
    // The presenter is on the minimal preset, with the live agent off: the
    // copied preset link must still carry the original parts.
    expect(
      demoLink(
        HREF,
        { hidden: [...minimal.hidden, 'demo-agent'], origin: 'manual' },
        preset.options
      )
    ).not.toBe(KIRA_ONBOARDING_LINK);
    expect(presetLink(HREF, preset)).toBe(KIRA_ONBOARDING_LINK);
    expect(presetLink(HREF, preset)).not.toContain('demo-hide');
  });

  it('opens the dashboard builder on the Agents route, whatever route is given', () => {
    const link = demoLink(HREF, ORIGINAL_CHOICE, {
      dashboardBuilder: true,
      route: '/mail',
    });
    expect(link).toBe(
      'https://example.test/demo/?demo-preset=original&demo-clean&demo-dashboard-builder=1#/agents'
    );
    expect(demoLink(HREF, ORIGINAL_CHOICE, { route: '/mail' })).not.toContain(
      'demo-dashboard-builder'
    );
  });

  it('carries a live scene', () => {
    expect(demoLink(HREF, ORIGINAL_CHOICE, { live: 'html-dashboard' })).toBe(
      'https://example.test/demo/?demo-preset=original&demo-clean&demo-live=html-dashboard'
    );
  });

  it('builds the dashboard links on the dashboards preset, German and light', () => {
    const builder = DEMO_LINK_PRESETS.find(
      (entry) => entry.id === 'dashboard-builder-my-day'
    );
    const live = DEMO_LINK_PRESETS.find(
      (entry) => entry.id === 'dashboard-live'
    );
    if (!builder || !live) throw new Error('missing dashboard presets');
    expect(presetLink(HREF, builder)).toBe(
      'https://example.test/demo/?demo-preset=dashboards&demo-clean&demo-start=signed-in&demo-locale=de&demo-theme=light&workspace-shell=off&demo-dashboard-builder=1#/agents'
    );
    expect(presetLink(HREF, live)).toBe(
      'https://example.test/demo/?demo-preset=dashboards&demo-clean&demo-start=signed-in&demo-locale=de&demo-theme=light&workspace-shell=off&demo-live=html-dashboard'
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

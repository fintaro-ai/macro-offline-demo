import { afterEach, describe, expect, it } from 'vitest';
import { applyFocusBootParam, readFocusMode } from '../focus/mode';
import { ORIGINAL_CHOICE } from './choice';
import { DEMO_LINK_PRESETS, demoLink, presenterLogo, presetLink } from './link';

const HREF = 'https://example.test/demo/?demo-tools#/mail/123';

afterEach(() => {
  localStorage.clear();
  history.replaceState(null, '', '/');
});

function preset(id: string) {
  const found = DEMO_LINK_PRESETS.find((entry) => entry.id === id);
  if (!found) throw new Error(`missing preset ${id}`);
  return found;
}

describe('the focus mode in a link', () => {
  it('leaves the parameter out unless a mode is chosen', () => {
    expect(demoLink(HREF, ORIGINAL_CHOICE)).not.toContain('demo-focus');
    const link = new URL(demoLink(HREF, ORIGINAL_CHOICE, { focus: 'stage' }));
    expect(link.searchParams.get('demo-focus')).toBe('stage');
    expect(link.searchParams.has('demo-tools')).toBe(false);
  });

  it('carries a chosen classic, so a link can switch a mode off', () => {
    expect(demoLink(HREF, ORIGINAL_CHOICE, { focus: 'classic' })).toContain(
      'demo-focus=classic'
    );
  });

  it('round-trips: the mode a link carries is the mode the next visitor gets', () => {
    for (const mode of ['reveal', 'focus', 'stage', 'quiet'] as const) {
      const link = new URL(
        demoLink(HREF, ORIGINAL_CHOICE, { focus: mode, route: '/mail' })
      );
      history.replaceState(null, '', `${link.search}${link.hash}`);
      applyFocusBootParam();
      expect(readFocusMode()).toBe(mode);
      expect(new URLSearchParams(location.search).get('demo-focus')).toBe(mode);
      expect(location.hash).toBe('#/mail');
    }
  });

  it('offers the onboarding in focus and built step by step', () => {
    expect(presetLink(HREF, preset('kira-onboarding-focus'))).toBe(
      'https://example.test/demo/?demo-preset=original&demo-brand=kira&demo-start=onboarding&demo-locale=de&demo-theme=light&demo-tour=onboarding&demo-focus=focus'
    );
    expect(presetLink(HREF, preset('kira-onboarding-reveal'))).toBe(
      'https://example.test/demo/?demo-preset=original&demo-brand=kira&demo-start=onboarding&demo-locale=de&demo-theme=light&demo-tour=onboarding&demo-focus=reveal'
    );
    // The light onboarding link stays as it was.
    expect(presetLink(HREF, preset('kira-onboarding-light'))).not.toContain(
      'demo-focus'
    );
  });
});

describe('the logo variant in a presenter link', () => {
  it("carries a classic presenter's variant with a kit", () => {
    const link = new URL(
      demoLink(HREF, ORIGINAL_CHOICE, {
        brand: 'kira',
        logo: presenterLogo('classic', true),
      })
    );
    expect(link.searchParams.get('demo-logo')).toBe('classic');
  });

  it('leaves the default out, and the variant without a kit', () => {
    expect(presenterLogo('workspace', true)).toBeUndefined();
    expect(presenterLogo('classic', false)).toBeUndefined();
    expect(
      demoLink(HREF, ORIGINAL_CHOICE, {
        brand: 'kira',
        logo: presenterLogo('workspace', true),
      })
    ).not.toContain('demo-logo');
  });
});

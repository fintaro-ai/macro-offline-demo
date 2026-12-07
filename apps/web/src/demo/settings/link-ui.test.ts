import { describe, expect, it } from 'vitest';
import { ORIGINAL_CHOICE } from './choice';
import { DEMO_LINK_PRESETS, demoLink, presetLink } from './link';

const HREF = 'https://example.test/demo/?demo-tools#/mail/123';

describe('the interface in a link', () => {
  it('leaves ?demo-ui out for Macro’s own interface', () => {
    expect(demoLink(HREF, ORIGINAL_CHOICE)).not.toContain('demo-ui');
  });

  it('carries the kit and no route or tools, so the link stays clean', () => {
    const link = new URL(
      demoLink(HREF, ORIGINAL_CHOICE, { ui: 'warmthunder', route: '/mail' })
    );
    expect(link.searchParams.get('demo-ui')).toBe('warmthunder');
    expect(link.searchParams.has('demo-tools')).toBe(false);
    expect(link.hash).toBe('');
  });

  it('offers a ready-made Warmthunder link', () => {
    const preset = DEMO_LINK_PRESETS.find(
      (entry) => entry.id === 'warmthunder'
    );
    if (!preset) throw new Error('missing the Warmthunder preset');
    const link = new URL(presetLink(HREF, preset));

    expect(link.searchParams.get('demo-ui')).toBe('warmthunder');
    expect(link.searchParams.get('demo-locale')).toBe('de');
    expect(link.searchParams.has('demo-tools')).toBe(false);
    expect(link.searchParams.has('demo-tour')).toBe(false);
  });
});

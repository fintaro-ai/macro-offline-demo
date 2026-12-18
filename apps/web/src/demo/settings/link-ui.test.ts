import { describe, expect, it } from 'vitest';
import { decodeStateCode } from '../url-state/code';
import { ORIGINAL_CHOICE } from './choice';
import {
  currentViewLink,
  DEMO_LINK_PRESETS,
  demoLink,
  presetLink,
} from './link';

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

describe('sharing the current view', () => {
  it('copies the page’s own address without the presenter’s tools', () => {
    const link = new URL(
      currentViewLink(
        'https://example.test/demo/?demo-brand=kira&demo-theme=dark&demo-light-theme=macro-light&demo-tools&demo-live=x#/mail/123?layout=split'
      )
    );
    expect(link.searchParams.has('demo-brand')).toBe(false);
    expect(decodeStateCode(link.searchParams.get('s') ?? '')?.p).toEqual({
      brand: 'kira',
      theme: 'dark',
      'light-theme': 'macro-light',
    });
    expect(link.searchParams.has('demo-tools')).toBe(false);
    expect(link.searchParams.has('demo-live')).toBe(false);
    expect(link.hash).toBe('#/mail/123?layout=split');
  });
});

describe('a link from the GitHub Pages build', () => {
  it('keeps the visitor’s Demo button: no ?demo-clean', () => {
    expect(demoLink(HREF, ORIGINAL_CHOICE)).toContain('demo-clean');
    const link = new URL(
      demoLink(HREF, ORIGINAL_CHOICE, { corner: true, theme: 'dark' })
    );
    expect(link.searchParams.has('demo-clean')).toBe(false);
    expect(link.searchParams.has('demo-tools')).toBe(false);
    expect(link.searchParams.get('demo-theme')).toBe('dark');
  });

  it('leaves it out of a ready-made link too', () => {
    const preset = DEMO_LINK_PRESETS[0];
    if (!preset) throw new Error('no presets');
    expect(presetLink(HREF, preset, { corner: true })).not.toContain(
      'demo-clean'
    );
  });
});

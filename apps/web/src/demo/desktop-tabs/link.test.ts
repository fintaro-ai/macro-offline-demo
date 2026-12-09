/** The link a presenter copies carries desktop tabs only when asked to. */
import { describe, expect, it } from 'vitest';
import { ORIGINAL_CHOICE } from '../settings/choice';
import { demoLink } from '../settings/link';

const HREF = 'https://example.test/demo/?demo-tools#/mail/123';

describe('desktop tabs in a link', () => {
  it('leaves the parameter out unless the presenter chooses', () => {
    expect(demoLink(HREF, ORIGINAL_CHOICE)).not.toContain('demo-desktop-tabs');
  });

  it('switches the mode on for the visitor', () => {
    const link = new URL(
      demoLink(HREF, ORIGINAL_CHOICE, { desktopTabs: true })
    );
    expect(link.searchParams.has('demo-desktop-tabs')).toBe(true);
    expect(link.searchParams.get('demo-desktop-tabs')).toBe('');
    // The public link stays plain Macro: no demo tools with it.
    expect(link.searchParams.has('demo-tools')).toBe(false);
  });

  it('can switch the mode off again, so a link can undo a visitor’s choice', () => {
    const link = new URL(
      demoLink(HREF, ORIGINAL_CHOICE, { desktopTabs: false })
    );
    expect(link.searchParams.get('demo-desktop-tabs')).toBe('off');
  });

  it('combines with the other choices and the page', () => {
    expect(
      demoLink(HREF, ORIGINAL_CHOICE, {
        theme: 'dark',
        desktopTabs: true,
        route: '/mail',
      })
    ).toBe(
      'https://example.test/demo/?demo-preset=original&demo-clean&demo-theme=dark&demo-desktop-tabs#/mail'
    );
  });
});

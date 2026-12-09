/** The link a presenter copies carries the workspace theme only when asked to. */
import { describe, expect, it } from 'vitest';
import { ORIGINAL_CHOICE } from '../settings/choice';
import { demoLink } from '../settings/link';

const HREF = 'https://example.test/demo/?demo-tools#/mail/123';

describe('the workspace theme in a link', () => {
  it('leaves the parameter out unless the presenter chooses', () => {
    expect(demoLink(HREF, ORIGINAL_CHOICE)).not.toContain('workspace-shell');
  });

  it('switches the theme on, without a name', () => {
    const link = new URL(
      demoLink(HREF, ORIGINAL_CHOICE, { workspaceShell: { on: true } })
    );
    expect(link.searchParams.get('workspace-shell')).toBe('');
    // The public link stays plain Macro: no demo tools with it.
    expect(link.searchParams.has('demo-tools')).toBe(false);
  });

  it('names the wordmark, encoded and cut to 32 characters', () => {
    const named = demoLink(HREF, ORIGINAL_CHOICE, {
      workspaceShell: { on: true, name: ' Müller & Söhne ' },
    });
    expect(named).toContain('workspace-shell=M%C3%BCller%20%26%20S%C3%B6hne');
    expect(new URL(named).searchParams.get('workspace-shell')).toBe(
      'Müller & Söhne'
    );
    const long = new URL(
      demoLink(HREF, ORIGINAL_CHOICE, {
        workspaceShell: { on: true, name: 'z'.repeat(50) },
      })
    );
    expect(long.searchParams.get('workspace-shell')).toBe('z'.repeat(32));
  });

  it('treats the words that mean off or on as no name, and a name with off as off', () => {
    const none = new URL(
      demoLink(HREF, ORIGINAL_CHOICE, {
        workspaceShell: { on: true, name: 'off' },
      })
    );
    expect(none.searchParams.get('workspace-shell')).toBe('');
    const off = new URL(
      demoLink(HREF, ORIGINAL_CHOICE, {
        workspaceShell: { on: false, name: 'Fintaro' },
      })
    );
    expect(off.searchParams.get('workspace-shell')).toBe('off');
  });

  it('combines with a brand, desktop tabs, the other choices and the page', () => {
    expect(
      demoLink(HREF, ORIGINAL_CHOICE, {
        brand: 'fintaro-workspace',
        theme: 'dark',
        desktopTabs: false,
        workspaceShell: { on: true, name: 'Fintaro' },
        route: '/mail',
      })
    ).toBe(
      'https://example.test/demo/?demo-preset=original&demo-clean&demo-brand=fintaro-workspace&demo-theme=dark&demo-desktop-tabs=off&workspace-shell=Fintaro#/mail'
    );
  });
});

import { render, screen } from '@solidjs/testing-library';
import type { JSX } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setAppliedIdentity } from './engine/identity';
import SidebarBrand from './sidebar-brand';

// The app's Button and split navigation pull in the icon set, which the demo
// project cannot load; a plain button keeps what this test reads.
vi.mock('@ui', () => ({
  Button: (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button
      type="button"
      aria-label={props['aria-label']}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  ),
}));
vi.mock('@components/app/app-sidebar/sidebar', () => ({
  navigateToSidebarView: vi.fn(),
}));
vi.mock('@components/app/split-layout/layout', () => ({
  useSplitLayout: () => ({ openWithSplit: vi.fn() }),
}));

const WORDMARK =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40"><path fill="#272F3C" d="M0 0h120v40H0z"/></svg>';
const INVERTED =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40"><path fill="#FFFFFF" d="M0 0h120v40H0z"/></svg>';

describe('SidebarBrand', () => {
  afterEach(() => setAppliedIdentity(undefined));

  it('renders nothing while the app is Original Macro', () => {
    const { container } = render(() => <SidebarBrand />);
    expect(container.innerHTML).toBe('');
  });

  it("shows the kit's wordmark and its inverted file for dark mode", () => {
    setAppliedIdentity({
      kitId: 'kira',
      appName: 'Kira Security',
      wordmark: { svg: WORDMARK },
      inverted: { svg: INVERTED },
      headingFamily: 'Inter',
    });
    render(() => <SidebarBrand />);
    const button = screen.getByRole('button', { name: 'Kira Security' });
    const marks = button.querySelectorAll('svg');
    expect(marks).toHaveLength(2);
    expect(marks[0]?.getAttribute('class')).toContain('dark-mode:hidden');
    expect(marks[1]?.getAttribute('class')).toContain('dark-mode:inline');
    expect(marks[1]?.innerHTML).toContain('#FFFFFF');
  });

  it("sets the kit's name when it has no wordmark file", () => {
    setAppliedIdentity({
      kitId: 'servas',
      appName: 'Servas',
      headingFamily: 'Inter',
    });
    render(() => <SidebarBrand />);
    const button = screen.getByRole('button', { name: 'Servas' });
    expect(button.textContent).toBe('Servas');
  });
});

import { fireEvent, render, screen } from '@solidjs/testing-library';
import type { JSX } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setAppliedIdentity } from './engine/identity';
import { setDemoLogoVariant } from './engine/logo-variant';
import SidebarBrandHeader from './sidebar-brand';

// The app's Button and split navigation pull in the icon set, which the demo
// project cannot load; a plain button keeps what this test reads.
vi.mock('@ui', () => ({
  Button: (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button
      type="button"
      aria-label={props['aria-label']}
      class={props.class}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  ),
}));
const navigateToSidebarView = vi.hoisted(() => vi.fn());
vi.mock('@components/app/app-sidebar/sidebar', () => ({
  navigateToSidebarView,
}));
vi.mock('@components/app/split-layout/layout', () => ({
  useSplitLayout: () => ({ openWithSplit: vi.fn() }),
}));
vi.mock('@app/lib/i18n', () => ({ t: (key: string) => key }));

const WORDMARK =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40"><path fill="#272F3C" d="M0 0h120v40H0z"/></svg>';
const INVERTED =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40"><path fill="#FFFFFF" d="M0 0h120v40H0z"/></svg>';

const KIRA = {
  kitId: 'kira',
  appName: 'Kira Secure Suite',
  wordmark: { svg: WORDMARK },
  inverted: { svg: INVERTED },
  headingFamily: 'Inter',
};

function renderHeader(onCollapse = vi.fn()) {
  render(() => (
    <SidebarBrandHeader onCollapse={onCollapse}>
      <div data-testid="original-header">Macro header</div>
    </SidebarBrandHeader>
  ));
  return onCollapse;
}

const header = () =>
  document.querySelector<HTMLElement>('[data-ui="sidebar-brand-header"]');

describe('SidebarBrandHeader', () => {
  afterEach(() => {
    setAppliedIdentity(undefined);
    setDemoLogoVariant('workspace');
    localStorage.clear();
    navigateToSidebarView.mockClear();
  });

  it("renders the app's original header while the app is Original Macro", () => {
    renderHeader();
    expect(screen.getByTestId('original-header')).toBeTruthy();
    expect(header()).toBeNull();
  });

  it('renders the original header for Original Macro in either variant', () => {
    setDemoLogoVariant('classic');
    renderHeader();
    expect(screen.getByTestId('original-header')).toBeTruthy();
  });

  it("leads with the kit's wordmark in the workspace header by default", () => {
    setAppliedIdentity(KIRA);
    renderHeader();
    expect(screen.queryByTestId('original-header')).toBeNull();
    expect(header()?.dataset.logoVariant).toBe('workspace');
    expect(header()?.className).toContain('h-14');
    const brand = screen.getByRole('button', { name: 'Kira Secure Suite' });
    const marks = brand.querySelectorAll('svg');
    expect(marks).toHaveLength(2);
    expect(marks[0]?.getAttribute('class')).toContain('h-[22px]');
    expect(marks[0]?.getAttribute('class')).toContain('dark-mode:hidden');
    expect(marks[1]?.getAttribute('class')).toContain('dark-mode:inline');
    expect(marks[1]?.innerHTML).toContain('#FFFFFF');
    // The wordmark comes first, the collapse button after it.
    const buttons = header()?.querySelectorAll('button');
    expect(buttons?.[0]).toBe(brand);
    expect(buttons?.[1]?.getAttribute('aria-label')).toBe(
      'nav.collapseSidebar'
    );
  });

  it('collapses the sidebar from the workspace header', () => {
    setAppliedIdentity(KIRA);
    const onCollapse = renderHeader();
    fireEvent.click(
      screen.getByRole('button', { name: 'nav.collapseSidebar' })
    );
    expect(onCollapse).toHaveBeenCalledOnce();
  });

  it('opens Home from the wordmark', () => {
    setAppliedIdentity(KIRA);
    renderHeader();
    fireEvent.click(screen.getByRole('button', { name: 'Kira Secure Suite' }));
    expect(navigateToSidebarView).toHaveBeenCalledWith(
      expect.objectContaining({ viewId: 'home', referredFrom: 'sidebar' })
    );
  });

  it("sets the kit's name when it has no wordmark file", () => {
    setAppliedIdentity({
      kitId: 'servas',
      appName: 'Servas',
      headingFamily: 'Inter',
    });
    renderHeader();
    const button = screen.getByRole('button', { name: 'Servas' });
    expect(button.textContent).toBe('Servas');
  });

  it('puts the wordmark beside the collapse button in the classic variant', () => {
    setAppliedIdentity(KIRA);
    setDemoLogoVariant('classic');
    const onCollapse = renderHeader();
    expect(header()?.dataset.logoVariant).toBe('classic');
    expect(header()?.className).toContain('h-10');
    const buttons = header()?.querySelectorAll('button');
    expect(buttons?.[0]?.getAttribute('aria-label')).toBe(
      'nav.collapseSidebar'
    );
    expect(buttons?.[1]?.getAttribute('aria-label')).toBe('Kira Secure Suite');
    fireEvent.click(
      screen.getByRole('button', { name: 'nav.collapseSidebar' })
    );
    expect(onCollapse).toHaveBeenCalledOnce();
  });

  it('switches treatment when the variant changes', () => {
    setAppliedIdentity(KIRA);
    renderHeader();
    expect(header()?.dataset.logoVariant).toBe('workspace');
    setDemoLogoVariant('classic');
    expect(header()?.dataset.logoVariant).toBe('classic');
  });
});

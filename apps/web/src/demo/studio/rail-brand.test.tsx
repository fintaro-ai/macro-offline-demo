import { setDockPosition, setDockSize } from '@components/app/dock-prefs';
import { render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it } from 'vitest';
import { setAppliedIdentity } from './engine/identity';
import { setDemoLogoVariant } from './engine/logo-variant';
import RailBrandGlyph from './rail-brand';

const ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#0B1F3A" d="M0 0h24v24H0z"/></svg>';

function renderGlyph() {
  render(() => (
    <button type="button" aria-label="Expand sidebar">
      <RailBrandGlyph>
        <svg data-testid="sidebar-icon" />
      </RailBrandGlyph>
    </button>
  ));
}

const mark = () => document.querySelector('[data-ui="rail-brand-mark"]');

describe('RailBrandGlyph', () => {
  afterEach(() => {
    setAppliedIdentity(undefined);
    setDemoLogoVariant('workspace');
    setDockPosition('left');
    setDockSize('large');
    localStorage.clear();
  });

  it('shows only the sidebar icon while the app is Original Macro', () => {
    renderGlyph();
    expect(mark()).toBeNull();
    expect(screen.getByTestId('sidebar-icon')).toBeTruthy();
  });

  it("shows the kit's mark, keeping the icon for hover and focus", () => {
    setAppliedIdentity({
      kitId: 'fintaro-workspace',
      appName: 'Fintaro',
      icon: { svg: ICON },
      headingFamily: 'Inter',
    });
    renderGlyph();
    expect(mark()?.getAttribute('class')).toContain(
      'size-[calc(var(--rail-button-size)-0.75rem)]'
    );
    expect(mark()?.innerHTML).toContain('#0B1F3A');
    const icon = screen.getByTestId('sidebar-icon');
    expect(icon.parentElement?.className).toContain(
      '[button:hover_&]:contents'
    );
  });

  it('shows the icon instead of the mark on touch screens, which cannot hover', () => {
    setAppliedIdentity({
      kitId: 'fintaro-workspace',
      appName: 'Fintaro',
      icon: { svg: ICON },
      headingFamily: 'Inter',
    });
    renderGlyph();
    expect(mark()?.getAttribute('class')).toContain('touch:hidden');
    expect(
      screen.getByTestId('sidebar-icon').parentElement?.className
    ).toContain('touch:contents');
  });

  it('stands on the line of the wide wordmark on the large side rail only', () => {
    setAppliedIdentity({
      kitId: 'kira',
      appName: 'Kira Secure Suite',
      icon: { svg: ICON },
      headingFamily: 'Inter',
    });
    renderGlyph();
    expect(mark()?.getAttribute('class')).toContain('translate-y-[3px]');
    setDockSize('small');
    expect(mark()?.getAttribute('class')).not.toContain('translate-y');
    setDockSize('large');
    setDockPosition('top');
    expect(mark()?.getAttribute('class')).not.toContain('translate-y');
  });

  it("shows a kit's monogram when it has no icon file", () => {
    setAppliedIdentity({
      kitId: 'servas',
      appName: 'Servas',
      headingFamily: 'Inter',
    });
    renderGlyph();
    expect(mark()?.textContent).toBe('S');
  });

  it('shows only the icon in the classic variant', () => {
    setAppliedIdentity({
      kitId: 'servas',
      appName: 'Servas',
      headingFamily: 'Inter',
    });
    setDemoLogoVariant('classic');
    renderGlyph();
    expect(mark()).toBeNull();
    expect(screen.getByTestId('sidebar-icon').parentElement?.tagName).toBe(
      'BUTTON'
    );
  });
});

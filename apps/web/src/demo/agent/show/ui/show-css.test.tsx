/**
 * What a show's stylesheet keeps the page from flashing up while the show has
 * the stage, and that the page is its own again without it.
 *
 *   bunx vitest run --project demo src/demo/agent/show/ui/show-css.test.tsx
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HoverCard } from '@core/component/HoverCard';
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { STAGE_ATTRIBUTE } from '../layout-size';

const CSS = readFileSync(join(__dirname, 'show.css'), 'utf8');

const root = document.documentElement;
let sheet: HTMLStyleElement;

beforeEach(() => {
  sheet = document.createElement('style');
  sheet.textContent = CSS;
  document.head.append(sheet);
});

afterEach(() => {
  cleanup();
  sheet.remove();
  root.removeAttribute(STAGE_ATTRIBUTE);
});

describe('the page while a show has the stage', () => {
  it('shows no hover card', async () => {
    render(() => (
      <HoverCard trigger="Lena" content="lena@kira.example" openDelay={0} />
    ));
    fireEvent.pointerEnter(screen.getByText('Lena'));
    const card = await screen.findByText('lena@kira.example');
    expect(getComputedStyle(card).display).not.toBe('none');
    root.toggleAttribute(STAGE_ATTRIBUTE, true);
    expect(getComputedStyle(card).display).toBe('none');
  });

  it('lets a composer menu come in late, and nothing else that holds one', () => {
    render(() => (
      <>
        <div data-testid="menu" data-holds-prompts class="z-modal-content" />
        <div data-testid="pane" data-holds-prompts />
      </>
    ));
    const animation = (id: string) =>
      getComputedStyle(screen.getByTestId(id)).animation;
    expect(animation('menu')).toBe('');
    root.toggleAttribute(STAGE_ATTRIBUTE, true);
    expect(animation('menu')).toBe(
      'demo-show-menu 120ms ease-out 120ms backwards'
    );
    expect(animation('pane')).toBe('');
  });
});

describe('the page beside the coach', () => {
  const styleRules = (rules: CSSRuleList | undefined): CSSStyleRule[] =>
    [...(rules ?? [])].flatMap((rule) => {
      if (rule instanceof CSSMediaRule) return styleRules(rule.cssRules);
      return rule instanceof CSSStyleRule ? [rule] : [];
    });
  const styleOf = (selector: string) =>
    styleRules(sheet.sheet?.cssRules).filter(
      ({ selectorText }) => selectorText === selector
    );

  it('keeps its width when a dialog pads it for a scroll bar', () => {
    // The padding is the body's own style, which jsdom lets win always.
    const important = styleOf('html[data-demo-show-column] > body').filter(
      ({ style }) => style.getPropertyPriority('padding-right') === 'important'
    );
    expect(important).toHaveLength(1);
  });

  it('has its dialogs in its middle, not in the window’s', () => {
    const [dialog] = styleOf('html[data-demo-show-column] .z-modal.inset-x-0');
    expect(dialog?.style.right).toBe('calc(280 * var(--show-unit))');
  });
});

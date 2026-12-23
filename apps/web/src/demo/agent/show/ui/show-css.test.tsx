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

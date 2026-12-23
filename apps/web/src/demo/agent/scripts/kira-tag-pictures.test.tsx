/**
 * The pictures on the cards of the KIRA day, as they are drawn.
 *
 *   bunx vitest run --project demo src/demo/agent/scripts/kira-tag-pictures.test.tsx
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Localized } from '../show/define';
import { callPicture, startPicture } from './kira-tag-pictures';

const STYLES = ['../show/pictures/pictures.css', '../show/ui/show.css'].map(
  (path) => readFileSync(join(__dirname, path), 'utf8')
);

const german = (choice: Localized) => choice.de;

let sheet: HTMLStyleElement;

beforeEach(() => {
  sheet = document.createElement('style');
  sheet.textContent = STYLES.join('\n');
  document.head.append(sheet);
});

afterEach(() => {
  cleanup();
  sheet.remove();
});

describe('the pictures of the KIRA day', () => {
  it('shows the start before its act: the branch list is still open', () => {
    const { container } = render(() => startPicture(german));
    const rows = [...container.querySelectorAll('.demo-pic-row')];
    const open = rows
      .filter((row) => row.querySelector('.demo-pic-box'))
      .map((row) => row.textContent);
    expect(open).toEqual(['Filialliste', 'Tablets', 'Ansprechperson']);
    expect(container.querySelector('.demo-pic-count')?.textContent).toBe('2/5');
  });

  it('lets the phone come in before it rings', () => {
    const { container } = render(() => callPicture(german));
    const phone = getComputedStyle(container.querySelector('.demo-pic-ring')!);
    const tile = getComputedStyle(
      container.querySelector('.demo-pic-ring .demo-pic-tile')!
    );
    expect(phone.animation).toMatch(/^demo-pic-rise 520ms .* both$/);
    expect(tile.animation).toBe('demo-pic-ring 1300ms ease-out infinite');
    expect(phone.animationDelay).toBe('calc(520ms + var(--at) * 190ms)');
    expect(tile.animationDelay).toBe('calc(1040ms + var(--at) * 190ms)');
  });
});

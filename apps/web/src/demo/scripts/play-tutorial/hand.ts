/**
 * The viewer's own hand: does what the hint says at the place its ring goes
 * around, with a real mouse and real keys, and knows nothing of the script.
 * Who follows the hints to the letter has to get to the end of the task.
 */
import type { Page } from 'playwright';
import type { Box } from './screen';

type Place = {
  kind: 'press' | 'write' | 'look';
  x: number;
  y: number;
};

const KEY_MS = 30;
/** The menu of names opens while its first letters are written. */
const MENU_MS = 1200;
const MOVE_STEPS = 12;
/** A checklist draws its square this far left of and below an item's corner. */
const SQUARE = { x: -13, y: 11 };

/** What there is in the ring, as a viewer sees it. */
function placeIn(page: Page, ring: Box): Promise<Place> {
  return page.evaluate(
    ({ box, square }): Place => {
      const middle = {
        x: (box.left + box.right) / 2,
        y: (box.top + box.bottom) / 2,
      };
      const fills = (element: Element) => {
        const { left, top, right, bottom } = element.getBoundingClientRect();
        return [
          left - box.left,
          top - box.top,
          right - box.right,
          bottom - box.bottom,
        ].every((gap) => Math.abs(gap) < 2);
      };
      const under = document
        .elementsFromPoint(middle.x, middle.y)
        .find((element) => !element.closest('[data-demo-show-layer]'));
      const around: Element[] = [];
      for (let one = under; one; one = one.parentElement ?? undefined) {
        around.push(one);
      }
      // A field and the line in it can be of the same size.
      const ringed = around.filter(fills);
      const isA = (selector: string) =>
        ringed.some((element) => element.matches(selector));
      const has = (selector: string) =>
        ringed.some((element) => element.querySelector(selector) !== null);

      if (isA('li[role="checkbox"]')) {
        return { kind: 'press', x: box.left + square.x, y: box.top + square.y };
      }
      const control =
        'a[href], button, [role="button"], [role="link"], [role="menuitem"], [role="option"]';
      if (isA(control) || under?.closest(control)) {
        return { kind: 'press', ...middle };
      }
      const field = 'input, textarea, [contenteditable="true"]';
      if (isA(field) || has(field)) return { kind: 'write', ...middle };
      return { kind: 'look', ...middle };
    },
    { box: ring, square: SQUARE }
  );
}

/** Writes what the hint quotes, else the question itself, and presses Enter. */
async function write(page: Page, hint: string, ask: string): Promise<void> {
  const [, quoted] = /[„“]([^“”]+)[“”]/.exec(hint) ?? [];
  const [, person] = /@([\p{L}\d]+)/u.exec(hint) ?? [];
  if (person) {
    await page.keyboard.type(`@${person}`, { delay: KEY_MS });
    await page.waitForTimeout(MENU_MS);
    await page.keyboard.press('Enter');
    await page.keyboard.type(' ');
  }
  await page.keyboard.type(quoted ?? ask, { delay: KEY_MS });
  await page.keyboard.press('Enter');
}

/** Does one thing at the ring; says what. */
export async function followHint(
  page: Page,
  { ring, hint, ask }: { ring: Box; hint: string; ask: string }
): Promise<Place['kind']> {
  const { kind, x, y } = await placeIn(page, ring);
  await page.mouse.move(x, y, { steps: MOVE_STEPS });
  if (kind === 'look') return kind;
  await page.mouse.click(x, y);
  if (kind === 'write') await write(page, hint, ask);
  return kind;
}

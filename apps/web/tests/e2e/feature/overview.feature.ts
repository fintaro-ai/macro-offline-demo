import { expect, test } from './feature-video';

/**
 * Demo spec that needs no backend and no login: it records the app shell
 * booting in the dev server. Copy it as the starting point for a feature demo
 * (stub backend calls with `page.route`, see helpers/graphql-stub.ts).
 */
test('Macro starten', async ({ page, step }) => {
  await step('App öffnen', async () => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
  });

  await step('Ladeanzeige erscheint', async () => {
    await expect(page.locator('body')).toBeVisible();
    await page.mouse.move(640, 360, { steps: 25 });
  });

  await step('Maus über das Logo bewegen', async () => {
    await page.mouse.move(900, 200, { steps: 25 });
    await page.mouse.move(640, 360, { steps: 25 });
  });
});

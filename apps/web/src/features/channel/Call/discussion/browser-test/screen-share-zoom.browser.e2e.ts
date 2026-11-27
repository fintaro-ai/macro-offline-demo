import { expect, type Page, test } from '@playwright/test';

const PATH =
  '/src/features/channel/Call/discussion/browser-test/call-overlay.html';

test.skip(process.env.CALL_FULL_HOST !== 'true');

async function openCall(page: Page) {
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      url.hostname === 'localhost' &&
      ['document', 'script', 'stylesheet', 'font', 'image'].includes(
        request.resourceType()
      ) &&
      !url.pathname.startsWith('/__macro_dev/')
    ) {
      await route.continue();
    } else {
      await route.fulfill({ status: 404, json: {} });
    }
  });
  await page.routeWebSocket('**/*', (socket) => socket.close());
  await page.goto(
    `${PATH}?count=3&chat=off&work=off&share=remote-pair&portraitShare=2`,
    { waitUntil: 'domcontentloaded' }
  );
}

test('shared screen zooms with the wheel, pans by dragging and resets on double click', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop');
  await openCall(page);
  const first = page.locator('[data-fixture-track="Shared screen 1"]');
  const second = page.locator('[data-fixture-track="Shared screen 2"]');
  await expect(first).toBeVisible({ timeout: 30_000 });
  await expect(second).toBeVisible();
  const fitted = await first.boundingBox();
  const other = await second.boundingBox();
  if (!fitted || !other) throw new Error('Both shares must be visible');

  const x = fitted.x + fitted.width / 2;
  const y = fitted.y + fitted.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -600);
  await expect
    .poll(async () => (await first.boundingBox())?.width ?? 0)
    .toBeGreaterThan(fitted.width * 1.1);
  await expect(first).toHaveAttribute('data-fixture-video-quality', '2');
  await expect(second).not.toHaveAttribute('data-fixture-video-quality', '2');

  const zoomed = await first.boundingBox();
  if (!zoomed) throw new Error('The zoomed share must be visible');
  await page.mouse.down();
  await page.mouse.move(x + 30, y + 20, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(async () => (await first.boundingBox())?.x ?? 0)
    .toBeGreaterThan(zoomed.x + 10);
  await page.screenshot({ path: info.outputPath('zoomed-share.png') });

  await page.mouse.dblclick(x, y);
  await expect
    .poll(async () => (await first.boundingBox())?.width)
    .toBeCloseTo(fitted.width);
  await expect(first).toHaveAttribute('data-fixture-video-quality', '0');
  expect(await second.boundingBox()).toEqual(other);

  await page.mouse.wheel(0, -650);
  await expect(first).toHaveAttribute('data-fixture-video-quality', '2');
  await page
    .getByRole('button', {
      name: "Pin Participant 2's screen",
      exact: true,
    })
    .first()
    .click();
  await expect(
    second.locator('xpath=ancestor::*[@data-call-stage]')
  ).toBeVisible();
  const firstTile = first.locator('xpath=ancestor::*[@data-call-tile]');
  await expect(firstTile).not.toHaveAttribute('data-call-stage');
  // The transformed image must still cover the center after the tile shrinks.
  await expect
    .poll(async () => {
      const image = await first.boundingBox();
      const tile = await firstTile.boundingBox();
      if (!image || !tile) return false;

      const centerX = tile.x + tile.width / 2;
      const centerY = tile.y + tile.height / 2;
      return (
        image.width > tile.width &&
        image.x < centerX &&
        image.x + image.width > centerX &&
        image.y < centerY &&
        image.y + image.height > centerY
      );
    })
    .toBe(true);
  await expect(first).toHaveAttribute('data-fixture-video-quality', '2');
  await expect(second).toHaveAttribute('data-fixture-video-quality', '0');
});

test('shared screen zooms with a touch pinch', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  await openCall(page);
  const screen = page.locator('[data-fixture-track="Shared screen 1"]');
  await expect(screen).toBeVisible({ timeout: 30_000 });
  const fitted = await screen.boundingBox();
  if (!fitted) throw new Error('The shared screen must be visible');

  const cdp = await page.context().newCDPSession(page);
  const x = fitted.x + fitted.width / 2;
  const y = fitted.y + fitted.height / 2;
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: x - 30, y, id: 0 },
      { x: x + 30, y, id: 1 },
    ],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { x: x - 90, y, id: 0 },
      { x: x + 90, y, id: 1 },
    ],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });

  await expect
    .poll(async () => (await screen.boundingBox())?.width ?? 0)
    .toBeGreaterThan(fitted.width * 1.5);
  await expect(screen).toHaveAttribute('data-fixture-video-quality', '2');
});

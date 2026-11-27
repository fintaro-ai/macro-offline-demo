import { expect, type Page, test } from '@playwright/test';

// Headless Chromium's shell reports notification permission as denied.
test.use({ headless: false });

test('two tabs share one subscription and a click names the inbox row', async ({
  context,
  page,
}) => {
  await page.request.post('/web-push-fixture-state');
  const source = await page.request.get('/app/web-push-sw.js');
  const worker = await source.text();
  expect(worker).not.toMatch(/\bfetch\b/);
  expect(worker).not.toMatch(/\bcaches\b/);
  expect(worker).toContain('/app/?webPush=');
  expect(worker).not.toContain('web-push-test');

  await page.goto('/app/web-push.html');
  const second = await context.newPage();
  await second.goto('/app/web-push.html');
  await context.grantPermissions(['notifications'], {
    origin: new URL(page.url()).origin,
  });

  await page
    .getByRole('button', { name: 'Enable desktop notifications' })
    .click();
  await second
    .getByRole('button', { name: 'Enable desktop notifications' })
    .click();
  await settle(page);
  await settle(second);

  expect(await fixtureState(page)).toEqual({ puts: 1, subscribed: true });
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem('web-push-fixture-subscribes'))
    )
    .toBe('1');

  const notificationId = '11111111-1111-4111-8111-111111111111';
  const observer = await context.newPage();
  await observer.goto('/web-push-observer');
  await expect
    .poll(() =>
      observer.evaluate(
        async () =>
          (await navigator.serviceWorker.getRegistration('/app/'))?.active
            ?.state
      )
    )
    .toBe('activated');
  // Both app tabs are closed before dispatching the push event.
  await page.close();
  await second.close();
  await expect.poll(() => askWorker(observer, 'web-push-windows')).toBe(0);
  await observer.evaluate(async (id) => {
    const registration = await navigator.serviceWorker.getRegistration('/app/');
    registration?.active?.postMessage({
      type: 'web-push-test',
      notificationId: id,
    });
  }, notificationId);
  await expect
    .poll(() => shownTitles(observer), { timeout: 20_000 })
    .toEqual(['Macro']);
  expect(await observer.evaluate(() => caches.keys())).toEqual([]);

  // A synthetic event has no permission to open a new window. Give the
  // click handler an existing app tab to focus and navigate.
  const app = await context.newPage();
  await app.goto('/app/web-push.html');
  await expect
    .poll(() =>
      app.evaluate(() => navigator.serviceWorker.controller?.scriptURL)
    )
    .toContain('/app/web-push-test-sw.js');
  const click = await askWorker(observer, 'web-push-click', notificationId);
  expect(click).toBe('navigated');
  await expect(app).toHaveURL(`/app/?webPush=${notificationId}`);

  await app.goto('/app/web-push.html');

  await app
    .getByRole('button', { name: 'Turn off desktop notifications' })
    .click();
  await settle(app);
  expect(await fixtureState(app)).toEqual({ puts: 1, subscribed: false });

  const gone = await app.evaluate(async () => {
    const response = await fetch('/notification/v1/web_push/subscriptions', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        endpoint: 'https://fcm.googleapis.com/fcm/send/fixture-one',
      }),
    });
    return response.status;
  });
  expect(gone).toBe(404);
});

function askWorker(page: Page, type: string, notificationId?: string) {
  return page.evaluate(
    async (message) => {
      const registration =
        await navigator.serviceWorker.getRegistration('/app/');
      if (!registration?.active) throw new Error('Push worker is not active');
      const worker = registration.active;
      const channel = new MessageChannel();
      return new Promise<unknown>((resolve) => {
        channel.port1.onmessage = (event) => {
          channel.port1.close();
          resolve(event.data);
        };
        worker.postMessage(message, [channel.port2]);
      });
    },
    { type, notificationId }
  );
}

async function fixtureState(page: Page) {
  return (await page.request.get('/web-push-fixture-state')).json();
}

function settle(page: Page) {
  return page.evaluate(() => {
    const pending = window.__webPushDone;
    if (!pending) throw new Error('web push click did not start');
    return pending;
  });
}

async function shownTitles(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration('/app/');
    const notes = (await registration?.getNotifications()) ?? [];
    return notes.map((note) => note.title);
  });
}

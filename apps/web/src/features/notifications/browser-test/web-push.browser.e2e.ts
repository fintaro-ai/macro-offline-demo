import { expect, type Page, test } from '@playwright/test';

// Headless Chromium's shell reports notification permission as denied.
test.use({ headless: false });

test('two tabs share one subscription and a click names the inbox row', async ({
  context,
  page,
}) => {
  const puts: string[] = [];
  let deleted = false;
  await context.route('**/web_push/vapid_public_key', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ publicKey: 'AAAA' }),
    })
  );
  await context.route('**/web_push/subscriptions', async (route) => {
    if (route.request().method() === 'PUT') {
      puts.push(route.request().postData() ?? '');
      await route.fulfill({ status: 200, body: '{}' });
      return;
    }
    if (route.request().method() === 'DELETE') {
      const status = deleted ? 404 : 200;
      deleted = true;
      await route.fulfill({ status, body: '{}' });
      return;
    }
    await route.fallback();
  });
  const source = await page.request.get('/web-push-sw.js');
  const worker = await source.text();
  expect(worker).not.toMatch(/\bfetch\b/);
  expect(worker).not.toMatch(/\bcaches\b/);
  expect(worker).toContain('/app/?webPush=');

  await page.goto('/web-push.html');
  const second = await context.newPage();
  await second.goto('/web-push.html');
  await context.grantPermissions(['notifications'], {
    origin: new URL(page.url()).origin,
  });
  await defocus(page);
  await defocus(second);

  await page
    .getByRole('button', { name: 'Enable desktop notifications' })
    .click();
  await second
    .getByRole('button', { name: 'Enable desktop notifications' })
    .click();
  await settle(page);
  await settle(second);

  expect(puts).toHaveLength(1);
  expect(puts[0]).not.toContain('GEHEIM');
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem('web-push-fixture-subscribes'))
    )
    .toBe('1');

  const notificationId = '11111111-1111-4111-8111-111111111111';
  const shown = await page.evaluate(async (id) => {
    const registration = await navigator.serviceWorker.ready;
    const worker = registration.active;
    const permission = Notification.permission;
    return new Promise<{ titles: string[]; error?: string }>((resolve) => {
      const timer = setTimeout(
        () =>
          resolve({
            titles: [],
            error: `${permission}: worker did not answer`,
          }),
        3000
      );
      navigator.serviceWorker.addEventListener(
        'message',
        function onMessage(event: MessageEvent) {
          const data = event.data as {
            type?: string;
            titles?: string[];
            error?: string;
          };
          if (data?.type !== 'web-push-shown') return;
          navigator.serviceWorker.removeEventListener('message', onMessage);
          clearTimeout(timer);
          resolve({
            titles: data.titles ?? [],
            error: data.error ? `${permission}: ${data.error}` : undefined,
          });
        }
      );
      worker?.postMessage({
        type: 'web-push-test',
        notificationId: id,
        force: true,
      });
    });
  }, notificationId);
  expect(shown.error).toBeUndefined();
  expect(shown.titles).toEqual(['Macro']);
  await expect.poll(() => shownTitles(page)).toEqual(['Macro']);

  const cacheNames = await page.evaluate(async () => {
    const names = await caches.keys();
    return names;
  });
  expect(cacheNames).toEqual([]);

  await page
    .getByRole('button', { name: 'Turn off desktop notifications' })
    .click();
  await settle(page);
  expect(deleted).toBe(true);

  const gone = await page.evaluate(async () => {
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

  await page.evaluate(async (id) => {
    const registration = await navigator.serviceWorker.ready;
    registration.active?.postMessage({
      type: 'web-push-test',
      notificationId: id,
      open: true,
    });
  }, notificationId);
  await expect
    .poll(() =>
      page
        .context()
        .pages()
        .map((item) => item.url())
        .join(' ')
    )
    .toContain('/app/?webPush=11111111-1111-4111-8111-111111111111');
});

function settle(page: Page) {
  return page.evaluate(() => {
    const pending = window.__webPushDone;
    if (!pending) throw new Error('web push click did not start');
    return pending;
  });
}

async function shownTitles(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    const notes = await registration.getNotifications();
    return notes.map((note) => note.title);
  });
}

async function defocus(page: Page) {
  try {
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setFocusEmulationEnabled', {
      enabled: false,
    });
  } catch {
    // Firefox does not expose this session. The worker still runs.
  }
}

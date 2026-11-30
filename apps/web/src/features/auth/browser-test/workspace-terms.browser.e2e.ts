import { expect, type Page, test } from '@playwright/test';
import type { AcceptWorkspaceTerms } from '@service-auth/generated/schemas/acceptWorkspaceTerms';

async function mockTerms(page: Page, initialVersion = '2026-11-26') {
  let version = initialVersion;
  const accepted = new Set<string>();
  const writes: AcceptWorkspaceTerms[] = [];
  await page.route('**/user/terms', async (route) => {
    const request = route.request();
    if (request.method() === 'POST') {
      const acceptance: AcceptWorkspaceTerms = request.postDataJSON();
      if (acceptance.textVersion !== version) {
        await route.fulfill({ status: 400 });
        return;
      }
      writes.push(acceptance);
      accepted.add(version);
    }
    await route.fulfill({
      json: {
        textVersion: version,
        accepted: version === '' || accepted.has(version),
        userId: 'macro|fixture@example.com',
      },
    });
  });
  return {
    writes,
    publish: (next: string) => {
      version = next;
    },
  };
}

test('opens the workspace without recording acceptance when terms are disabled', async ({
  page,
}) => {
  const server = await mockTerms(page, '');
  await page.goto('/workspace-terms.html');

  await expect(page.getByRole('heading', { name: 'Übersicht' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(server.writes).toEqual([]);
});

test('blocks a direct sign-in until explicit acceptance and requests each new version', async ({
  page,
}, testInfo) => {
  const server = await mockTerms(page);
  await page.goto('/workspace-terms.html');
  const dialog = page.getByRole('dialog', { name: 'Nutzungsbedingungen' });
  const accept = dialog.getByRole('button', { name: 'Annehmen' });
  const workspace = page.getByRole('heading', { name: 'Übersicht' });
  await expect(accept).toBeVisible();
  await expect(dialog.getByText('Fassung vom 26. November 2026')).toBeVisible();
  await expect(workspace).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Abmelden' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await page.mouse.click(4, 4);
  await expect(accept).toBeVisible();
  expect(server.writes).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('01-erster-login.png') });

  await accept.click();
  await expect(workspace).toBeVisible();
  await expect(dialog).toHaveCount(0);
  expect(server.writes).toMatchObject([
    {
      expectedUserId: 'macro|fixture@example.com',
      textVersion: '2026-11-26',
      source: 'dialog',
      client: 'web',
    },
  ]);
  await page.reload();
  await expect(workspace).toBeVisible();
  expect(server.writes).toHaveLength(1);

  server.publish('2026-11-27');
  await page.reload();
  await expect(accept).toBeVisible();
  await expect(dialog.getByText('Fassung vom 27. November 2026')).toBeVisible();
  await expect(workspace).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath('02-fassungswechsel.png'),
  });
  await accept.click();
  await expect(workspace).toBeVisible();
  await expect(dialog).toHaveCount(0);
  expect(server.writes.map((write) => write.textVersion)).toEqual([
    '2026-11-26',
    '2026-11-27',
  ]);
  await page.screenshot({ path: testInfo.outputPath('03-nach-annahme.png') });
});

test('records the registration source on explicit confirmation in that flow', async ({
  page,
}) => {
  const server = await mockTerms(page);
  await page.goto('/workspace-terms.html?registration');
  const proceed = page.getByRole('button', { name: 'Fortfahren' });
  await expect(proceed).toBeEnabled();
  expect(server.writes).toEqual([]);
  await proceed.click();
  await expect(page.getByRole('heading', { name: 'Übersicht' })).toBeVisible();
  expect(server.writes).toMatchObject([
    { textVersion: '2026-11-26', source: 'registrierung', client: 'web' },
  ]);
});

test('refreshes a stale offer before recording acceptance', async ({
  page,
}) => {
  const server = await mockTerms(page);
  await page.goto('/workspace-terms.html');
  await expect(page.getByText('Fassung vom 26. November 2026')).toBeVisible();

  server.publish('2026-11-27');
  await page.getByRole('button', { name: 'Annehmen' }).click();
  await expect(page.getByText('Fassung vom 27. November 2026')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Übersicht' })).toHaveCount(0);
  expect(server.writes).toEqual([]);

  await page.getByRole('button', { name: 'Annehmen' }).click();
  await expect(page.getByRole('heading', { name: 'Übersicht' })).toBeVisible();
  expect(server.writes.map((write) => write.textVersion)).toEqual([
    '2026-11-27',
  ]);
});

test('signs out after a failed check without recording an acceptance', async ({
  page,
}) => {
  const methods: string[] = [];
  await page.route('**/user/terms', async (route) => {
    methods.push(route.request().method());
    await route.fulfill({ status: 500 });
  });
  await page.route('**/signed-out', async (route) => {
    await route.fulfill({ body: 'Abgemeldet', contentType: 'text/plain' });
  });
  await page.goto('/workspace-terms.html');
  await expect(page.getByRole('alert')).toContainText(
    'konnte nicht geprüft werden'
  );
  await expect(page.getByRole('button', { name: 'Annehmen' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Abmelden' }).click();
  await expect(page.getByText('Abgemeldet')).toBeVisible();
  expect(methods).toEqual(['GET']);
});

test('holds the workspace when a status response belongs to another account', async ({
  page,
}) => {
  await page.route('**/user/terms', async (route) => {
    await route.fulfill({
      json: {
        textVersion: '2026-11-26',
        accepted: true,
        userId: 'macro|other@example.com',
      },
    });
  });
  await page.goto('/workspace-terms.html');
  await expect(page.getByRole('alert')).toContainText(
    'konnte nicht geprüft werden'
  );
  await expect(page.getByRole('heading', { name: 'Übersicht' })).toHaveCount(0);
});

import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@app/lib/analytics', () => ({ analytics: { posthog: {} } }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function load(vendorLinks: 'true' | 'false' | undefined) {
  vi.stubEnv('VITE_ENABLE_UPSTREAM_VENDOR_LINKS', vendorLinks);
  vi.resetModules();
  return import('./docs-links');
}

it('links every list view to the upstream docs by default', async () => {
  const { LIST_VIEW_DOCS_URL } = await load(undefined);
  expect(LIST_VIEW_DOCS_URL.mail).toBe('https://docs.macro.com/product/email');
  expect(LIST_VIEW_DOCS_URL.agents).toBeDefined();
});

it('has no docs link for any list view when vendor links are disabled', async () => {
  const { LIST_VIEW_DOCS_URL } = await load('false');
  expect(Object.values(LIST_VIEW_DOCS_URL)).toEqual([]);
});

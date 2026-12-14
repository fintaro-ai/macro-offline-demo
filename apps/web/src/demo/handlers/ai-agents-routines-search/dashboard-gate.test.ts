import { afterEach, expect, it, vi } from 'vitest';

const tools = vi.hoisted(() => ({ on: false }));

vi.mock('../../tools', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../tools')>()),
  get DEMO_TOOLS() {
    return tools.on;
  },
}));

const CREATE =
  'Erstelle das Dashboard „Standortvergleich“ mit Stornos pro Monat, Montagsvergleich.';

async function loadDomain() {
  vi.resetModules();
  await import('./index');
  const { aiProviders } = await import('./ai/provider');
  const { titleFor } = await import('./ai/scripted');
  return {
    ids: aiProviders().map((provider) => provider.id),
    title: titleFor('free-form', CREATE, 'de'),
  };
}

afterEach(() => {
  tools.on = false;
});

it('leaves the dashboard builder out of the chat on the plain URL', async () => {
  const domain = await loadDomain();

  expect(domain.ids).not.toContain('dashboard-artifacts');
  expect(domain.title).not.toBe('Standortvergleich');
});

it('answers dashboard commands and names the session with demo tools', async () => {
  tools.on = true;
  const domain = await loadDomain();

  expect(domain.ids).toContain('dashboard-artifacts');
  expect(domain.title).toBe('Standortvergleich');
});

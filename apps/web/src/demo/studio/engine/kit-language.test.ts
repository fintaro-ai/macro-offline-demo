import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readDemoMeta, writeDemoMeta } from '../../store/meta';
import { completeKit } from './derive';
import {
  offerPickedKitLanguage,
  resetPickedKitLanguageOffer,
} from './kit-language';
import { originalMacroKit } from './original';

type Action = { label: string; onClick: () => void };

const hoisted = vi.hoisted(() => ({
  success: vi.fn((_message: string, _options?: { actions?: Action[] }) => 7),
  dismiss: vi.fn(),
  switchDemoLocale: vi.fn(async () => {}),
}));

vi.mock('@core/component/Toast/Toast', () => ({
  toast: { success: hoisted.success, dismiss: hoisted.dismiss },
}));
vi.mock('../../tools', () => ({ DEMO_TOOLS: true }));
vi.mock('../../lifecycle', () => ({
  switchDemoLocale: hoisted.switchDemoLocale,
}));

const KIT = completeKit({
  schema: 'macro-demo-brandkit/1',
  id: 'demo-kit',
  name: 'Demo kit',
  appName: 'Nordwerk',
  status: 'custom',
  logos: {},
  colors: { primary: '#2f3e46', accent: '#b5835a' },
  typography: {
    heading: { family: 'Inter Variable', source: 'bundled' },
    body: { family: 'Inter Variable', source: 'bundled' },
    mono: { family: 'JetBrains Mono', source: 'bundled' },
  },
  shape: { radius: 6, density: 'default' },
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
});

function actions(): Action[] {
  return hoisted.success.mock.calls[0]?.[1]?.actions ?? [];
}

beforeEach(() => {
  localStorage.clear();
  resetPickedKitLanguageOffer();
  vi.clearAllMocks();
});
afterEach(() => localStorage.clear());

describe('offerPickedKitLanguage', () => {
  it('offers German once per page for a branded kit', async () => {
    writeDemoMeta({ locale: 'en' });
    const save = vi.fn(async () => {});

    await offerPickedKitLanguage(KIT, save);
    await offerPickedKitLanguage(KIT, save);

    expect(hoisted.success).toHaveBeenCalledTimes(1);
    expect(actions()).toHaveLength(2);
    expect(hoisted.switchDemoLocale).not.toHaveBeenCalled();
  });

  it('saves, records German and switches the world on Switch', async () => {
    writeDemoMeta({ locale: 'en' });
    const order: string[] = [];
    const save = vi.fn(async () => {
      order.push('save');
    });
    hoisted.switchDemoLocale.mockImplementation(async () => {
      order.push(`switch:${readDemoMeta().language}`);
    });

    await offerPickedKitLanguage(KIT, save);
    actions()[0]?.onClick();
    await vi.waitFor(() => expect(order).toEqual(['save', 'switch:de']));
    expect(hoisted.switchDemoLocale).toHaveBeenCalledWith('de', 'de');
    expect(hoisted.dismiss).toHaveBeenCalledWith(7);
  });

  it('records the current language on Keep, so no boot switches it', async () => {
    writeDemoMeta({ locale: 'en' });

    await offerPickedKitLanguage(KIT, async () => {});
    actions()[1]?.onClick();

    expect(readDemoMeta().language).toBe('en');
    expect(hoisted.switchDemoLocale).not.toHaveBeenCalled();
  });

  it('asks nothing for Original Macro, a chosen language or the German world', async () => {
    writeDemoMeta({ locale: 'en' });
    await offerPickedKitLanguage(originalMacroKit(), async () => {});
    writeDemoMeta({ locale: 'en', language: 'en' });
    await offerPickedKitLanguage(KIT, async () => {});
    writeDemoMeta({ locale: 'de' });
    await offerPickedKitLanguage(KIT, async () => {});

    expect(hoisted.success).not.toHaveBeenCalled();
  });
});

import { CONSENT_TEXT_VERSION } from '@app/lib/analytics/consent/policy';
import type { ConsentDecision } from '@service-auth/generated/schemas/consentDecision';
import type { ConsentState } from '@service-auth/generated/schemas/consentState';
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AnalyticsConsentBar } from './AnalyticsConsentBar';
import { ConsentSettings } from './ConsentSettings';

const { useQuery, mutateAsync } = vi.hoisted(() => ({
  useQuery: vi.fn(),
  mutateAsync: vi.fn(),
}));

vi.mock('@queries/auth/user-consent', () => ({
  useUserConsentQuery: useQuery,
  useRecordConsentMutation: () => ({ isPending: false, mutateAsync }),
}));
vi.mock('@app/lib/analytics', () => ({ analytics: {} }));
vi.mock('@app/lib/analytics/consent/config', () => ({
  CONSENT_REQUIRED: true,
  HEATMAPS_AVAILABLE: true,
}));
vi.mock('@app/lib/i18n', () => ({ t: (key: string) => key }));
vi.mock('@ui', async () => ({
  ...(await import('../../components/ui/components/Button')),
  ...(await import('../../components/ui/components/ComposerSurface')),
  ...(await import('../../components/ui/components/ToggleSwitch')),
  ...(await import('../../components/ui/utils/classname')),
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-25T19:01:00Z'));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

it('shows the bar when the API heatmaps proof is older within the same millisecond', () => {
  useQuery.mockReturnValue({
    isPending: false,
    data: {
      serverObjection: false,
      statistik: {
        granted: true,
        textVersion: CONSENT_TEXT_VERSION,
        decidedAt: '2026-11-25T19:00:00.123200Z',
      },
      heatmaps: {
        granted: false,
        textVersion: CONSENT_TEXT_VERSION,
        decidedAt: '2026-11-25T19:00:00.123100Z',
      },
    } satisfies ConsentState,
  });

  render(() => <AnalyticsConsentBar signedIn={() => true} />);
  expect(
    screen.getByRole('region', { name: 'analyticsConsent.barLabel' })
  ).toBeDefined();
});

it.each([
  {
    previous: 'revoked',
    statistik: { granted: false, decidedAt: '2026-11-25T19:00:00Z' },
    heatmaps: { granted: false, decidedAt: '2026-11-24T19:00:00Z' },
  },
  {
    previous: 'expired',
    statistik: { granted: true, decidedAt: '2025-10-24T19:00:00Z' },
    heatmaps: { granted: true, decidedAt: '2025-10-24T19:00:01Z' },
  },
])(
  'keeps heatmaps off and closes the bar when turning $previous statistics back on',
  ({ statistik, heatmaps }) => {
    const [state, setState] = createSignal<ConsentState>({
      serverObjection: false,
      statistik: {
        ...statistik,
        textVersion: CONSENT_TEXT_VERSION,
      },
      heatmaps: {
        ...heatmaps,
        textVersion: CONSENT_TEXT_VERSION,
      },
    });
    useQuery.mockReturnValue({
      isPending: false,
      get data() {
        return state();
      },
    });
    mutateAsync.mockImplementation(async (decisions: ConsentDecision[]) => {
      for (const { purpose, granted, textVersion } of decisions) {
        setState((previous) => ({
          ...previous,
          [purpose]: {
            granted,
            textVersion,
            decidedAt: new Date().toISOString(),
          },
        }));
      }
    });

    render(() => (
      <>
        <ConsentSettings />
        <AnalyticsConsentBar signedIn={() => true} />
      </>
    ));
    fireEvent.click(
      screen.getByRole('switch', { name: 'analyticsConsent.statistikLabel' })
    );

    expect(mutateAsync).toHaveBeenCalledWith([
      expect.objectContaining({ purpose: 'statistik', granted: true }),
      expect.objectContaining({ purpose: 'heatmaps', granted: false }),
    ]);
    expect(
      screen.queryByRole('region', { name: 'analyticsConsent.barLabel' })
    ).toBeNull();
    expect(
      screen.getByRole<HTMLInputElement>('switch', {
        name: 'analyticsConsent.heatmapsLabel',
      }).checked
    ).toBe(false);
  }
);

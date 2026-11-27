import { ok } from 'neverthrow';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  scheduledFetch: vi.fn(),
  githubStatus: vi.fn(),
}));

vi.mock('@core/constant/servers', () => ({
  SERVER_HOSTS: { 'scheduled-action': '/scheduled-action' },
  NATIVE_SESSION_SERVICE_URLS: [],
  SYNC_SERVICE_HOSTS: {},
}));
vi.mock('@core/util/fetchWithToken', () => ({
  fetchWithToken: mocks.scheduledFetch,
}));
vi.mock('@service-auth/client', () => ({
  authServiceClient: { checkGithubLinkStatus: mocks.githubStatus },
}));
vi.mock('@queries/client', () => ({ queryClient: {} }));
vi.mock('@queries/soup/normalized-cache', () => ({
  invalidateAllSoup: vi.fn(),
}));
vi.mock('@app/lib/analytics', () => ({ analytics: {} }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it.each([
  [undefined, undefined],
  ['true', 'true'],
  ['false', 'false'],
  ['false', 'true'],
  ['true', 'false'],
])(
  'uses the scheduler switch (%s) and GitHub status switch (%s) independently',
  async (scheduler, githubStatus) => {
    vi.resetModules();
    vi.stubEnv('VITE_ENABLE_SCHEDULED_ACTIONS', scheduler);
    vi.stubEnv('VITE_ENABLE_GITHUB_LINK_STATUS', githubStatus);
    mocks.scheduledFetch.mockResolvedValue(ok([]));
    mocks.githubStatus.mockResolvedValue(
      ok({ reauthentication_required: false })
    );

    const { scheduledActionClient } = await import('./client');
    const { fetchGithubLinkStatus } = await import('@queries/auth/github-link');

    await scheduledActionClient.listSchedules();
    await scheduledActionClient.listSuggestions({ timezone: 'UTC' });
    await scheduledActionClient.runNow({ scheduleId: 'routine-id' });
    const github = await fetchGithubLinkStatus();

    if (scheduler === 'false') {
      expect(mocks.scheduledFetch).not.toHaveBeenCalled();
    } else {
      expect(mocks.scheduledFetch.mock.calls.map(([url]) => url)).toEqual([
        '/scheduled-action/scheduled-actions?include_events=true',
        '/scheduled-action/suggestions?timezone=UTC',
        '/scheduled-action/scheduled-actions/routine-id/execute',
      ]);
    }

    if (githubStatus === 'false') {
      expect(mocks.githubStatus).not.toHaveBeenCalled();
      expect(github.status).toBe('unlinked');
    } else {
      expect(mocks.githubStatus).toHaveBeenCalledOnce();
      expect(github.status).toBe('linked');
    }
  }
);

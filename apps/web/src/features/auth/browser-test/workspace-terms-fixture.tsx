import '@fontsource-variable/inter';
import '../../../index.css';
import { AnalyticsContextProvider } from '@app/lib/analytics/analytics-context';
import { setInterfaceLanguage } from '@app/lib/i18n';
import { APP_NAME } from '@core/constant/appName';
import { SERVER_HOSTS } from '@core/constant/servers';
import { UserContextProvider } from '@core/context/user';
import { resetQueryAccountSession } from '@queries/auth/account-scope';
import { authKeys } from '@queries/auth/keys';
import { queryClient } from '@queries/client';
import { authServiceClient } from '@service-auth/client';
import type { WorkspaceTermsStatus } from '@service-auth/generated/schemas/workspaceTermsStatus';
import { QueryClientProvider } from '@tanstack/solid-query';
import { err, ok } from 'neverthrow';
import { render } from 'solid-js/web';
import { WorkspaceTermsGate } from '../workspace-terms-gate';

setInterfaceLanguage('de');

async function termsRequest(init?: RequestInit) {
  const response = await fetch('/user/terms', init);
  if (!response.ok) {
    return err([
      { code: 'HTTP_ERROR' as const, message: 'Terms request failed' },
    ]);
  }
  const status: WorkspaceTermsStatus = await response.json();
  return ok(status);
}

authServiceClient.getWorkspaceTerms = (signal) => termsRequest({ signal });
authServiceClient.acceptWorkspaceTerms = (acceptance) =>
  termsRequest({ method: 'POST', body: JSON.stringify(acceptance) });

SERVER_HOSTS['auth-logout'] = new URL('/signed-out', location.origin).href;
authServiceClient.logout = async () => ok({});

const params = new URLSearchParams(location.search);
if (params.has('registration')) {
  await resetQueryAccountSession({ workspaceRegistration: true });
}
await queryClient.fetchQuery({
  queryKey: authKeys.userInfo.queryKey,
  queryFn: async () => ({
    authenticated: true,
    id: 'macro|fixture@example.com',
  }),
});

const root = document.getElementById('app');
if (!root) throw new Error('Fixture root is missing');

render(
  () => (
    <QueryClientProvider client={queryClient}>
      <AnalyticsContextProvider>
        <UserContextProvider>
          <WorkspaceTermsGate>
            <main class="min-h-dvh bg-page text-ink">
              <header class="border-b border-edge px-8 py-4 font-semibold">
                {APP_NAME}
              </header>
              <section class="mx-auto max-w-2xl px-8 py-16">
                <h1 class="text-2xl font-semibold">Übersicht</h1>
              </section>
            </main>
          </WorkspaceTermsGate>
        </UserContextProvider>
      </AnalyticsContextProvider>
    </QueryClientProvider>
  ),
  root
);

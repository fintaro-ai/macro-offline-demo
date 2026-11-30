import { formatLocale, t } from '@app/lib/i18n';
import {
  beginInteraction,
  TraceFlow,
  usePending,
} from '@app/observability/flow';
import { dismissBootShell } from '@components/app/boot-shell';
import { useLogout } from '@core/auth/logout';
import { IMPRINT_URL, PRIVACY_URL, TERMS_URL } from '@core/constant/legalLinks';
import { useIsAuthenticated, useUserId } from '@core/context/user';
import { fireAndForget } from '@core/util/fireAndForget';
import { getPlatform } from '@core/util/platform';
import {
  captureQueryAccount,
  isWorkspaceRegistration,
  type QueryAccount,
} from '@queries/auth/account-scope';
import {
  useAcceptWorkspaceTerms,
  useWorkspaceTermsQuery,
} from '@queries/auth/workspace-terms';
import { queryReadyGate } from '@queries/gate';
import { Button, Dialog, ImperativeDialogHost } from '@ui';
import {
  createMemo,
  createUniqueId,
  type JSX,
  onMount,
  type ParentProps,
  Show,
} from 'solid-js';

/** Hold signed-in routes until the server confirms acceptance for this session. */
export function WorkspaceTermsGate(props: ParentProps) {
  const signedIn = useIsAuthenticated();
  const userId = useUserId();
  const account = createMemo(() => captureQueryAccount(userId()));

  return (
    <Show when={signedIn() === true} fallback={props.children}>
      <Show
        when={account()}
        keyed
        fallback={
          <WorkspaceTermsPrompt>
            <p role="status" class="text-sm">
              {t('workspaceTerms.loading')}
            </p>
          </WorkspaceTermsPrompt>
        }
      >
        {(owner) => (
          <TraceFlow name="workspace.terms">
            <WorkspaceTermsCheck account={owner}>
              {props.children}
            </WorkspaceTermsCheck>
          </TraceFlow>
        )}
      </Show>
    </Show>
  );
}

function WorkspaceTermsCheck(props: ParentProps<{ account: QueryAccount }>) {
  const status = useWorkspaceTermsQuery(props.account);
  const acceptance = useAcceptWorkspaceTerms(props.account);
  const registration = () => isWorkspaceRegistration(props.account.session);
  const current = () =>
    status.isSuccess && !status.data.accepted ? status.data : undefined;
  usePending('workspace.terms.status', () => status.isPending);

  async function accept() {
    const terms = current();
    if (!terms || status.isFetching || acceptance.isPending) return;
    const interaction = beginInteraction('workspace.terms.accept');
    try {
      await acceptance.mutateAsync({
        textVersion: terms.textVersion,
        appVersion: import.meta.env.__APP_VERSION__ ?? 'dev',
        client: getPlatform(),
        source: registration() ? 'registrierung' : 'dialog',
        parentSpan: interaction.span,
      });
    } catch {
      // Refresh the offer if the published version changed before acceptance.
      interaction.span.error('Acceptance failed');
      await status.refetch();
    } finally {
      interaction.end();
    }
  }

  return (
    <Show
      when={queryReadyGate(status) && status.data.accepted}
      fallback={
        <WorkspaceTermsPrompt
          actions={
            <>
              <Show when={status.isError}>
                <Button
                  type="button"
                  onClick={() =>
                    fireAndForget(status.refetch(), 'workspace-terms')
                  }
                >
                  {t('workspaceTerms.retry')}
                </Button>
              </Show>
              <Show when={current()}>
                <Button
                  type="button"
                  disabled={status.isFetching || acceptance.isPending}
                  onClick={() => fireAndForget(accept(), 'workspace-terms')}
                >
                  {registration()
                    ? t('workspaceTerms.continue')
                    : t('workspaceTerms.accept')}
                </Button>
              </Show>
            </>
          }
        >
          <Show when={current()}>
            {(terms) => (
              <>
                <p class="text-sm text-ink-muted">
                  {t('workspaceTerms.version', {
                    version: new Intl.DateTimeFormat(formatLocale(), {
                      dateStyle: 'long',
                      timeZone: 'UTC',
                    }).format(new Date(terms().textVersion)),
                  })}
                </p>
                <div class="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                  <a
                    class="underline underline-offset-2"
                    href={TERMS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t('workspaceTerms.termsLink')}
                  </a>
                  <a
                    class="underline underline-offset-2"
                    href={PRIVACY_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t('workspaceTerms.privacyLink')}
                  </a>
                  <Show when={IMPRINT_URL}>
                    {(href) => (
                      <a
                        class="underline underline-offset-2"
                        href={href()}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t('workspaceTerms.imprintLink')}
                      </a>
                    )}
                  </Show>
                </div>
              </>
            )}
          </Show>
          <Show when={status.isPending}>
            <p role="status" class="text-sm">
              {t('workspaceTerms.loading')}
            </p>
          </Show>
          <Show when={status.isError}>
            <p role="alert" class="text-sm">
              {t('workspaceTerms.loadFailed')}
            </p>
          </Show>
          <Show when={acceptance.isError}>
            <p role="alert" class="text-sm">
              {t('workspaceTerms.saveFailed')}
            </p>
          </Show>
        </WorkspaceTermsPrompt>
      }
    >
      {props.children}
    </Show>
  );
}

function WorkspaceTermsPrompt(props: ParentProps<{ actions?: JSX.Element }>) {
  const logout = useLogout();
  const titleId = createUniqueId();
  const descriptionId = createUniqueId();

  // Route shells are held back until acceptance, so the dialog takes over boot.
  onMount(dismissBootShell);

  return (
    <>
      <ImperativeDialogHost />
      <Dialog
        open
        keepOpenOnNavigation
        position="center"
        class="w-full sm:max-w-md"
        onEscapeKeyDown={(event) => event.preventDefault()}
      >
        <div class="flex flex-col gap-4 p-6 text-ink">
          <Dialog.Title id={titleId} class="text-lg font-semibold">
            {t('workspaceTerms.title')}
          </Dialog.Title>
          <Dialog.Description id={descriptionId} class="text-sm text-ink-muted">
            {t('workspaceTerms.description')}
          </Dialog.Description>
          {props.children}
          <div class="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => fireAndForget(logout(), 'logout')}
            >
              {t('commands.logout')}
            </Button>
            {props.actions}
          </div>
        </div>
      </Dialog>
    </>
  );
}

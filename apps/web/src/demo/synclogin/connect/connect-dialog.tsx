import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { useAddConnectorServerMutation } from '@queries/connectors';
import { Button, Dialog, Panel } from '@ui';
import { createSignal, createUniqueId, Show } from 'solid-js';
import { match } from 'ts-pattern';
import { DEMO_MODE } from '../../mode';
import { DEMO_TOOLS } from '../../tools';
import { SyncLoginMark } from '../mark';
import {
  checkDomain,
  type DomainProblem,
  demoDomain,
  type SyncLoginCompany,
} from './company';

type ConnectSyncLoginDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The connection exists and its row is in the list. */
  onConnected: () => void;
};

function problemText(problem: DomainProblem, domain: string): string {
  return match(problem)
    .with('not-a-domain', () =>
      t('demoSynclogin.domNotADomain', { example: demoDomain() })
    )
    .with('not-set-up', () => t('demoSynclogin.domNotSetUp', { domain }))
    .with('already-connected', () => t('demoSynclogin.domAlreadyConnected'))
    .exhaustive();
}

/** The company behind the domain, before anything is connected. */
function CompanyPreview(props: { company: SyncLoginCompany }) {
  return (
    <section
      class="flex items-start gap-3 rounded-lg border border-edge-muted p-3"
      data-synclogin-preview
    >
      <SyncLoginMark class="size-8" />
      <div class="flex min-w-0 flex-col gap-1">
        <h3 class="text-sm font-medium text-ink">{props.company.name}</h3>
        <p class="text-xs text-ink-muted wrap-anywhere">
          {t('demoSynclogin.domSignInAddress', {
            host: props.company.signInHost,
          })}
        </p>
        <p class="text-xs text-ink-muted">{t('demoSynclogin.domAgentNote')}</p>
      </div>
    </section>
  );
}

/**
 * Settings › Integrations › + SyncLogin: the company's domain, what it stands
 * for, then the connection, which the demo's own `/connectors` route keeps.
 * Demo tools only.
 */
export function ConnectSyncLoginDialog(props: ConnectSyncLoginDialogProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  return <ConnectSyncLogin {...props} />;
}

function ConnectSyncLogin(props: ConnectSyncLoginDialogProps) {
  const [domain, setDomain] = createSignal('');
  const [checking, setChecking] = createSignal(false);
  const [company, setCompany] = createSignal<SyncLoginCompany>();
  const [problem, setProblem] = createSignal<string>();
  const addServer = useAddConnectorServerMutation();
  const hintId = createUniqueId();

  const edit = (value: string) => {
    setDomain(value);
    setChecking(false);
    setCompany(undefined);
    setProblem(undefined);
  };

  const close = () => {
    edit('');
    props.onOpenChange(false);
  };

  const check = async () => {
    const asked = domain().trim();
    if (!asked || checking()) return;
    setChecking(true);
    setProblem(undefined);
    const found = await checkDomain(asked);
    // Closed or changed meanwhile: the answer is for a question no longer asked.
    if (!checking() || domain().trim() !== asked) return;
    setChecking(false);
    found.match(
      (known) => setCompany(known),
      (reason) => setProblem(problemText(reason, asked))
    );
  };

  const connect = (found: SyncLoginCompany) => {
    if (addServer.isPending) return;
    setProblem(undefined);
    addServer.mutate(
      { name: found.name, url: found.serverUrl },
      {
        onSuccess: () => {
          close();
          props.onConnected();
        },
        onError: () => setProblem(t('demoSynclogin.domFailed')),
      }
    );
  };

  const submit = () => {
    const found = company();
    if (found) connect(found);
    else fireAndForget(check(), 'demo-synclogin.check-domain');
  };

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      position="center"
      visibleScrim
      class="w-100 max-w-[calc(100vw-2rem)]"
    >
      <Panel depth={2} class="rounded-xl">
        <Panel.Header class="p-6">
          <span class="text-ink text-sm font-semibold">
            {t('demoSynclogin.domTitle')}
          </span>
        </Panel.Header>
        <Panel.Body class="p-6">
          <form
            class="flex flex-col gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <div class="flex flex-col gap-1.5">
              <label class="flex flex-col gap-1.5">
                <span class="text-xs text-ink-muted">
                  {t('demoSynclogin.domField')}
                </span>
                <input
                  type="text"
                  inputmode="url"
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck={false}
                  class="settings-input w-full"
                  placeholder={demoDomain()}
                  aria-describedby={hintId}
                  value={domain()}
                  onInput={(event) => edit(event.currentTarget.value)}
                />
              </label>
              <p id={hintId} class="text-xs text-ink-extra-muted">
                {t('demoSynclogin.domDemoHint', { domain: demoDomain() })}
              </p>
            </div>
            <Show when={problem()}>
              {(text) => (
                <p role="alert" class="text-xs text-failure">
                  {text()}
                </p>
              )}
            </Show>
            <Show when={company()}>
              {(found) => <CompanyPreview company={found()} />}
            </Show>
            <div class="flex justify-end gap-2 pt-1">
              <Button type="button" variant="ghost" size="sm" onClick={close}>
                {t('demoSynclogin.cancel')}
              </Button>
              <Show
                when={company()}
                fallback={
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={!domain().trim() || checking()}
                  >
                    {checking()
                      ? t('demoSynclogin.domChecking')
                      : t('demoSynclogin.domCheck')}
                  </Button>
                }
              >
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={addServer.isPending}
                >
                  {addServer.isPending
                    ? t('demoSynclogin.domConnecting')
                    : t('demoSynclogin.domConnect')}
                </Button>
              </Show>
            </div>
          </form>
        </Panel.Body>
      </Panel>
    </Dialog>
  );
}

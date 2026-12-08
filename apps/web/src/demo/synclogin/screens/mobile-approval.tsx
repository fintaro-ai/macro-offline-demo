import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import { t } from '@app/lib/i18n';
import { MobileDrawer } from '@components/app/mobile/MobileDrawer';
import { SheetGroup } from '@components/app/mobile/SheetGroup';
import { SheetRow } from '@components/app/mobile/SheetRow';
import { isMobileWidth } from '@core/mobile/mobileWidth';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import EyeIcon from '@icon/system/regular/eye.svg';
import ProhibitIcon from '@icon/system/regular/prohibit.svg';
import RobotIcon from '@icon/system/regular/robot.svg';
import { Button } from '@ui';
import { createSignal, Match, Show, Switch } from 'solid-js';

/*
 * Freigabe unterwegs (SyncLogin demo). The phone variant of the password
 * agent-access request (Passwörter › Agent-Zugriff) as a bottom sheet with
 * Erlauben and Ablehnen. The sheet stays open until a decision is made, then
 * shows the outcome. Phone width only, demo tools only.
 */

type Decision = 'approved' | 'denied';

function MobileApprovalContent() {
  const [open, setOpen] = createSignal(true);
  const [decision, setDecision] = createSignal<Decision>();

  const agentName = () => t('demoSynclogin.agentAssistant');

  const close = () => setOpen(false);

  // Closing ends the request. Reopening starts a fresh request, so the flow can be shown again.
  const reopen = () => {
    setDecision(undefined);
    setOpen(true);
  };

  return (
    <>
      <MobileDrawer
        side="bottom"
        open={open()}
        onOpenChange={(next) => {
          // The request cannot be dismissed by accident: it is answered first.
          if (next || decision() !== undefined) setOpen(next);
        }}
      >
        <MobileDrawer.Portal>
          <MobileDrawer.Overlay />
          <MobileDrawer.Content
            aria-label={t('demoSynclogin.agentAccessLabel')}
            maxHeight={90}
          >
            <MobileDrawer.Handle aria-hidden="true" />
            <MobileDrawer.ScrollBody>
              <div class="flex flex-col gap-4 px-4 pt-2 pb-4">
                <div class="flex flex-col gap-1">
                  <p class="text-xs text-ink-muted">
                    {t('demoSynclogin.agentAccessLabel')}
                  </p>
                  <MobileDrawer.Title class="text-base font-semibold text-ink">
                    {t('demoSynclogin.agentApprovalTitle', {
                      name: agentName(),
                    })}
                  </MobileDrawer.Title>
                  <MobileDrawer.Description class="text-sm text-ink-muted">
                    {t('demoSynclogin.agentApprovalConsequence', {
                      name: agentName(),
                    })}
                  </MobileDrawer.Description>
                </div>

                <SheetGroup aria-label={t('demoSynclogin.agentAccessLabel')}>
                  <SheetRow icon={<RobotIcon class="size-4.5" />}>
                    <span class="text-sm">{agentName()}</span>
                  </SheetRow>
                  <SheetRow icon={<EyeIcon class="size-4.5" />}>
                    <span class="text-sm">
                      {t('demoSynclogin.agentAssistantScopes')}
                    </span>
                  </SheetRow>
                </SheetGroup>

                <Show
                  when={decision()}
                  fallback={
                    <div class="flex flex-col gap-2">
                      <Button
                        variant="primary"
                        size="sheet"
                        class="w-full"
                        onClick={() => setDecision('approved')}
                      >
                        {t('demoSynclogin.allow')}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sheet"
                        class="w-full"
                        onClick={() => setDecision('denied')}
                      >
                        {t('demoSynclogin.deny')}
                      </Button>
                    </div>
                  }
                >
                  {(result) => (
                    <div class="flex flex-col gap-2">
                      <div role="status">
                        <SheetGroup>
                          <SheetRow
                            icon={
                              <Show
                                when={result() === 'approved'}
                                fallback={
                                  <ProhibitIcon class="size-4.5 text-failure-ink" />
                                }
                              >
                                <CheckCircleIcon class="size-4.5 text-success" />
                              </Show>
                            }
                          >
                            <Show
                              when={result() === 'approved'}
                              fallback={
                                <span class="text-sm text-failure-ink">
                                  {t('demoSynclogin.denied')}
                                </span>
                              }
                            >
                              <span class="text-sm text-success">
                                {t('demoSynclogin.allowed')}
                              </span>
                            </Show>
                          </SheetRow>
                        </SheetGroup>
                      </div>
                      <Button
                        variant="ghost"
                        size="sheet"
                        class="w-full"
                        onClick={close}
                      >
                        {t('demoSynclogin.closeSheet')}
                      </Button>
                    </div>
                  )}
                </Show>
              </div>
            </MobileDrawer.ScrollBody>
          </MobileDrawer.Content>
        </MobileDrawer.Portal>
      </MobileDrawer>
      <Show when={!open()}>
        <div class="flex justify-center px-4 pt-4">
          <Button
            variant="secondary"
            size="sheet"
            class="w-full"
            onClick={reopen}
          >
            {t('demoSynclogin.reopenRequest')}
          </Button>
        </div>
      </Show>
    </>
  );
}

/** Above phone width the sheet has no place, so the screen says so in one line. */
function PhoneOnlyNote() {
  return (
    <p class="text-sm text-ink-muted">
      {t('demoSynclogin.mobileApprovalPhoneOnly')}
    </p>
  );
}

/** Freigabe unterwegs: the phone sheet for an agent access request. Renders nothing outside demo tools; above phone width it shows a one-line note. */
export function MobileApprovalScreen() {
  return (
    <Show when={DEMO_MODE && DEMO_TOOLS}>
      <Switch fallback={<PhoneOnlyNote />}>
        <Match when={isMobileWidth()}>
          <MobileApprovalContent />
        </Match>
      </Switch>
    </Show>
  );
}

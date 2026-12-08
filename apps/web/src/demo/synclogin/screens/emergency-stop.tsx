import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import {
  SettingsCard,
  SettingsRow,
  SettingsSection,
} from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import { Badge, Button, confirmDialog } from '@ui';
import { Show } from 'solid-js';
import { createStore } from 'solid-js/store';

/*
 * Notbremse (SyncLogin demo). One settings section: a status badge in the
 * header (aktiv or pausiert), and one row whose danger button pauses every
 * agent after a confirmation dialog. Resuming shows a toast. The screen is
 * mounted on its own route and inside Settings › SyncLogin, two separate
 * pages, so the pause lives at module scope: leaving a page and coming back
 * keeps it. Nothing is sent anywhere. Demo tools only.
 */

const [emergency, setEmergency] = createStore({ paused: false });

function EmergencyStopContent() {
  const paused = () => emergency.paused;

  const pauseAll = async () => {
    const confirmed = await confirmDialog({
      title: t('demoSynclogin.emergencyConfirmTitle'),
      body: t('demoSynclogin.emergencyConfirmBody'),
      confirmLabel: t('demoSynclogin.emergencyPause'),
      cancelLabel: t('demoSynclogin.cancel'),
      tone: 'danger',
    });
    if (!confirmed) return;
    setEmergency('paused', true);
    toast.alert(t('demoSynclogin.emergencyPausedDemo'));
  };

  const resume = () => {
    setEmergency('paused', false);
    toast.success(t('demoSynclogin.emergencyResumedDemo'));
  };

  return (
    <SettingsSection
      title={t('demoSynclogin.emergencyTitle')}
      description={t('demoSynclogin.emergencyDescription')}
      actions={
        <Badge role="status" variant={paused() ? 'outline' : 'success'}>
          {paused()
            ? t('demoSynclogin.emergencyStatusPaused')
            : t('demoSynclogin.emergencyStatusActive')}
        </Badge>
      }
    >
      <SettingsCard>
        <SettingsRow
          label={t('demoSynclogin.emergencyRowLabel')}
          description={
            paused()
              ? t('demoSynclogin.emergencyPausedDescription')
              : t('demoSynclogin.emergencyRowDescription')
          }
          muted={paused()}
          stackOnNarrow
        >
          <Show
            when={!paused()}
            fallback={
              <Button variant="outline" onClick={resume}>
                {t('demoSynclogin.emergencyResume')}
              </Button>
            }
          >
            <Button
              variant="danger"
              onClick={() =>
                fireAndForget(pauseAll(), 'demo-synclogin.emergency-stop')
              }
            >
              {t('demoSynclogin.emergencyPause')}
            </Button>
          </Show>
        </SettingsRow>
      </SettingsCard>
    </SettingsSection>
  );
}

/** Notbremse: pauses all agent access. Renders only with demo tools. */
export function EmergencyStopScreen() {
  return (
    <Show when={DEMO_MODE && DEMO_TOOLS}>
      <EmergencyStopContent />
    </Show>
  );
}

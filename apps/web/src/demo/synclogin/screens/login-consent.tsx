import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import { MacroMarkIcon } from '@app/features/onboarding/components/macro-mark-icon';
import { t } from '@app/lib/i18n';
import CheckIcon from '@icon/system/regular/check.svg';
import { Badge, Button, Card, Item } from '@ui';
import { DEMO_TEAM } from '../../seed/world';
import { SyncLoginMark } from '../mark';

/** The decision the consent step hands back to the sign-in flow. */
export type LoginConsentProps = {
  /**
   * Called with `true` when the person allows the listed rights, and with
   * `false` when they deny them; a denial goes back and does not continue.
   */
  onDone: (allowed: boolean) => void;
};

/**
 * The consent step of the SyncLogin sign-in: which rights Macro receives
 * from SyncLogin, with Erlauben und weiter and Ablehnen, in Macro's dialog
 * surface. Demo tools only; renders nothing in any other build.
 */
export function LoginConsentScreen(props: LoginConsentProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  return (
    <div class="elevated-surface flex w-full max-w-md flex-col gap-5 p-6">
      <Badge variant="outline" size="sm" class="mx-auto">
        <SyncLoginMark class="size-3" />
        {t('demoSynclogin.demoBadge')}
      </Badge>

      <div class="flex items-center justify-center gap-3" aria-hidden="true">
        <MacroMarkIcon class="h-4 w-6 text-ink" />
        <ConnectorDots />
        <SyncLoginMark class="size-5 text-ink" />
      </div>

      <h2 class="text-center text-lg font-medium text-ink">
        {t('demoSynclogin.consentTitle')}
      </h2>

      <Card variant="filled" depth={3}>
        <Card.Body>
          <ul class="flex flex-col gap-2">
            <ConsentRight>{t('demoSynclogin.consentName')}</ConsentRight>
            <ConsentRight>{t('demoSynclogin.consentEmail')}</ConsentRight>
            <ConsentRight>
              {t('demoSynclogin.consentTeam', { team: DEMO_TEAM.name })}
            </ConsentRight>
          </ul>
        </Card.Body>
      </Card>

      <div class="flex flex-col gap-2">
        <Button
          variant="primary"
          size="md"
          fullWidth
          onClick={() => props.onDone(true)}
        >
          {t('demoSynclogin.consentAllow')}
        </Button>
        <Button
          variant="secondary"
          size="md"
          fullWidth
          onClick={() => props.onDone(false)}
        >
          {t('demoSynclogin.deny')}
        </Button>
      </div>

      <p class="text-center text-xs text-ink-extra-muted">
        {t('demoSynclogin.consentChangeLater')}
      </p>
    </div>
  );
}

/** The three dots that connect Macro's mark to SyncLogin's mark. */
function ConnectorDots() {
  return (
    <span class="flex gap-1">
      <span class="size-1 rounded-full bg-ink-extra-muted" />
      <span class="size-1 rounded-full bg-ink-extra-muted" />
      <span class="size-1 rounded-full bg-ink-extra-muted" />
    </span>
  );
}

/** One right Macro receives, as a list row with a check. */
function ConsentRight(props: { children: string }) {
  return (
    <li class="list-none">
      <Item size="sm" class="p-0">
        <Item.Icon>
          <CheckIcon class="size-4 text-ink-muted" />
        </Item.Icon>
        <Item.Content>
          <Item.Title>{props.children}</Item.Title>
        </Item.Content>
      </Item>
    </li>
  );
}

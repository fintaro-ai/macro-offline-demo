import { APP_NAME } from '@core/constant/appName';
import type { EmailConnectionProviders } from '@service-auth/generated/schemas';
import {
  Button,
  Dialog,
  type ManagedDialogProps,
  openDialog,
  Panel,
} from '@ui';
import { Match, type Owner, Show, Switch } from 'solid-js';
import {
  type ConnectIntent,
  connectableProviders,
  type EmailProvider,
} from './mailbox';
import { OutlookBetaBadge } from './OutlookBetaBadge';

export type { EmailProvider } from './mailbox';

/** How Google is offered: as a Gmail mailbox, for its calendar alone, or not. */
export type GoogleOffer = 'mailbox' | 'calendar' | 'none';

/**
 * Shared provider choice for onboarding, empty states and additional inboxes.
 * Outlook appears only when the server offers it to this user.
 */
export function EmailProviderDialog(
  props: ManagedDialogProps & {
    onSelect: (provider: EmailProvider) => void;
    disabled?: boolean;
    outlookAvailable: boolean;
    /** Defaults to a Gmail mailbox. */
    google?: GoogleOffer;
    /** The grant includes calendar permissions, which Google shows unchecked. */
    calendarConsent?: boolean;
  }
) {
  const google = () => props.google ?? 'mailbox';
  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      position="center"
      class="w-120 max-w-[calc(100vw-2rem)]"
    >
      <Panel depth={2} class="rounded-xl">
        <Panel.Header class="px-6">
          <Dialog.Title class="text-ink text-sm font-semibold">
            {google() === 'calendar' ? 'Connect calendar' : 'Connect email'}
          </Dialog.Title>
        </Panel.Header>
        <Panel.Body class="p-6 font-sans flex flex-col gap-3">
          <Dialog.Description class="text-ink-muted text-sm/tight">
            <Switch>
              <Match when={google() === 'mailbox' && props.outlookAvailable}>
                Connect Gmail, Outlook.com, or an individual Microsoft 365
                account.
              </Match>
              <Match when={google() === 'mailbox'}>
                Connect a Gmail or Google Workspace account.
              </Match>
              <Match when={google() === 'calendar' && props.outlookAvailable}>
                Connect Google Calendar, Outlook.com, or an individual Microsoft
                365 account.
              </Match>
              <Match when={google() === 'calendar'}>
                Connect a Google account for its calendar.
              </Match>
              <Match when={props.outlookAvailable}>
                Connect Outlook.com or an individual Microsoft 365 account.
              </Match>
            </Switch>
          </Dialog.Description>
          <Show when={props.calendarConsent && google() !== 'none'}>
            <p class="text-ink-muted text-sm/tight">
              Google leaves its permission boxes unticked. Tick both Google
              Calendar permissions before you press Continue, or the account
              will not be connected.
            </p>
          </Show>
          <Show when={google() === 'mailbox'}>
            <p class="text-ink-muted text-sm/tight">
              {APP_NAME} connects an account's email and calendar together, so
              keep the email permissions checked on the provider's screen.
            </p>
          </Show>
          <Show when={google() !== 'none'}>
            <Button
              variant="secondary"
              disabled={props.disabled}
              onClick={() => props.onSelect('GMAIL')}
            >
              {google() === 'calendar' ? 'Google Calendar' : 'Gmail'}
            </Button>
          </Show>
          <Show when={props.outlookAvailable}>
            <Button
              variant="secondary"
              disabled={props.disabled}
              onClick={() => props.onSelect('OUTLOOK')}
            >
              Outlook / Microsoft 365
              <OutlookBetaBadge />
            </Button>
          </Show>
          <Button
            variant="ghost"
            disabled={props.disabled}
            onClick={() => props.onOpenChange(false)}
          >
            Cancel
          </Button>
        </Panel.Body>
      </Panel>
    </Dialog>
  );
}

/**
 * Cancellation resolves without starting an OAuth attempt. With a single
 * provider on offer for the intent there is nothing to choose; with none
 * (Gmail off for a mailbox, Outlook unavailable) nothing starts.
 */
export async function selectEmailProvider(
  owner: Owner | null,
  intent: ConnectIntent,
  providers: EmailConnectionProviders
): Promise<EmailProvider | undefined> {
  const available = connectableProviders(providers, intent);
  if (available.length === 0) return undefined;
  // Google shows its calendar permissions unticked and connects nothing when
  // they stay that way, so the hint is shown even with no choice to make.
  const calendarConsent = intent === 'calendar' && available.includes('GMAIL');
  if (available.length === 1 && !calendarConsent) return available[0];
  let selected: EmailProvider | undefined;
  const handle = openDialog(
    EmailProviderDialog,
    {
      outlookAvailable: available.includes('OUTLOOK'),
      google: providers.gmail ? 'mailbox' : 'calendar',
      calendarConsent,
      onSelect: (provider) => {
        selected = provider;
        handle.close();
      },
    },
    { owner }
  );
  await handle.closed;
  return selected;
}

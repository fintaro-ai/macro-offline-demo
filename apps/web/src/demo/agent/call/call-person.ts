/**
 * Calling a call agent from the demo's own entry points: the user card's
 * Call action and Cmd+K's "<name> anrufen". Both open the direct message the
 * person would open, then start the call the way the DM's Call button does
 * (`join_call=start`, `joinChannelCall`): the same call, lifecycle and house AI
 * answer as the button, with or without the demo's tools.
 */

import type { CreatableBlock } from '@app/features/command/types';
import { t } from '@app/lib/i18n';
import { joinChannelCall } from '@channel/Call/join-channel-call';
import {
  type ChannelDirectory,
  useOptionalChannelDirectory,
} from '@core/context/channels';
import { useUserId } from '@core/context/user';
import { fireAndForget } from '@core/util/fireAndForget';
import { useOpenDirectMessage } from '@core/util/open-direct-message';
import PhoneIcon from '@icon/system/regular/phone-call.svg';
import { existingDirectMessage } from '@queries/channel/get-or-create-dm';
import { demoCallableUsers } from '../../settings/access';

export type CallPersonDeps = {
  viewerId: string | undefined;
  directory?: Pick<
    ChannelDirectory,
    'channels' | 'complete' | 'removalsCurrent'
  >;
  openDm: (
    recipientId: string,
    options?: { preferNewSplit?: boolean }
  ) => Promise<unknown>;
};

/**
 * Opens the DM with `recipientId` and starts its call. A DM that does not
 * exist yet has no call to start: it opens empty, as a person's DM does.
 */
export async function callPerson(
  deps: CallPersonDeps,
  recipientId: string,
  options: { preferNewSplit?: boolean } = {}
): Promise<void> {
  const viewerId = deps.viewerId;
  if (!viewerId || recipientId === viewerId) return;
  await deps.openDm(recipientId, options);
  const existing = await existingDirectMessage(
    viewerId,
    recipientId,
    deps.directory
  );
  const channelId = existing.isOk() ? existing.value.channelId : undefined;
  if (channelId) await joinChannelCall(channelId, { kind: 'start' });
}

/** The hook form of `callPerson` for components. */
export function useCallPerson(): (
  recipientId: string,
  options?: { preferNewSplit?: boolean }
) => Promise<void> {
  const viewerId = useUserId();
  const directory = useOptionalChannelDirectory();
  const openDm = useOpenDirectMessage();
  return (recipientId, options) =>
    callPerson(
      { viewerId: viewerId(), directory, openDm },
      recipientId,
      options
    );
}

/**
 * Cmd+K's "<name> anrufen" for the page's call agent. Listed only while one
 * is callable (`demoCallableUsers`), so a plain page has no entry.
 */
export function callPersonCommand(
  call: (recipientId: string) => Promise<void>,
  close: () => void
): CreatableBlock {
  return {
    id: 'CallPerson',
    get label() {
      return t('demo.callPersonCommand', {
        name: demoCallableUsers()[0]?.name ?? '',
      });
    },
    icon: PhoneIcon,
    description: () => t('demo.callPersonDescription'),
    keywords: ['call', 'phone', 'anrufen', 'anruf', 'ai', 'ki'],
    blockName: 'call',
    enabled: () => demoCallableUsers().length > 0,
    runWithInputFocused: false,
    keyDownHandler: () => {
      const user = demoCallableUsers()[0];
      close();
      if (user) fireAndForget(call(user.id), 'demo-call-person');
      return true;
    },
  };
}

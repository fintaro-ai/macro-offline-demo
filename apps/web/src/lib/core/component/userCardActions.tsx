import { useCallPerson } from '@app/demo/agent/call/call-person';
import { DEMO_MODE } from '@app/demo/mode';
import { demoCallableUser } from '@app/demo/settings/access';
import { useAgentProfile } from '@app/features/agent-dashboards/agent-profile';
import { createScreenUserCardAction } from '@app/features/agent-screen/screen-user-action';
import { createCrmUserCardAction } from '@app/features/crm/crm-user-action';
import { createBotSettingsUserCardAction } from '@app/features/settings/bot-settings-user-action';
import { t } from '@app/lib/i18n';
import { useSplitLayout } from '@components/app/split-layout/layout';
import { toast } from '@core/component/Toast/Toast';
import { isBotPrincipalId } from '@core/constant/macroAgent';
import { useUserId } from '@core/context/user';
import { useIsConnectedSecondaryInbox } from '@core/user';
import { fireAndForget } from '@core/util/fireAndForget';
import { useOpenDirectMessage } from '@core/util/open-direct-message';
import WideChat from '@icon/system/regular/chat.svg';
import CopyIcon from '@icon/system/regular/copy.svg';
import WideTask from '@icon/system/regular/list-checks.svg';
import PhoneIcon from '@icon/system/regular/phone-call.svg';
import UserCircleIcon from '@icon/system/regular/user-circle.svg';
import {
  type Accessor,
  type Component,
  type ComponentProps,
  createMemo,
} from 'solid-js';

/** The person a user card describes. */
export type UserCardTarget = {
  displayName: string;
  email?: string;
  id?: string;
  isDeleted?: boolean;
  photoUrl?: string;
};

type UserCardActionId =
  | 'open-profile'
  | 'copy-email'
  | 'copy-name'
  | 'open-contact'
  | 'open-settings'
  | 'dm'
  | 'call'
  | 'view-screen'
  | 'assign-task';

export type UserCardAction = {
  id: UserCardActionId;
  label: string;
  icon: Component<ComponentProps<'svg'>>;
  /** Writes to the clipboard: confirm in place instead of dismissing the card. */
  copies?: boolean;
  onSelect: (event: MouseEvent) => void | Promise<void>;
};

function copyableName(
  displayName: string,
  email: string | undefined
): string | undefined {
  const name = displayName.trim();
  if (!name) return undefined;
  if (name.toLowerCase() === 'me') return undefined;
  if (email && name.toLowerCase() === email.toLowerCase()) return undefined;
  const localPart = email?.split('@')[0];
  if (localPart && name.toLowerCase() === localPart.toLowerCase()) {
    return undefined;
  }
  return name;
}

/**
 * The actions a user card offers, shared by every presentation of it: the
 * hover card on pointer devices and the bottom sheet on touch ones.
 *
 * Dismissal is left to the caller — a hover card stays open to show that a
 * copy landed, a sheet closes after a successful action.
 */
export function useUserCardActions(
  target: Accessor<UserCardTarget>
): Accessor<UserCardAction[]> {
  const currentUserId = useUserId();
  const isConnectedSecondaryInbox = useIsConnectedSecondaryInbox();
  const { popoverSplit } = useSplitLayout();
  const openDm = useOpenDirectMessage();
  const agentProfile = useAgentProfile();
  // Demo builds only: DEMO_MODE is fixed per build, so the hook order is too.
  const callPerson = DEMO_MODE ? useCallPerson() : undefined;

  const userId = () => target().id;
  const canTreatAsUser = () =>
    !!userId() && !target().isDeleted && !isConnectedSecondaryInbox(userId());
  // An agent is mentioned like a person and hovers like one, but there is
  // nobody on the other end of a direct message to it: an agent answers where
  // it was mentioned, and a DM channel it never reads would look like a
  // conversation that is simply being ignored.
  const canDirectMessage = () =>
    canTreatAsUser() && !isBotPrincipalId(userId());

  const contactAction = createCrmUserCardAction(() => target().email);
  const settingsAction = createBotSettingsUserCardAction(userId);
  const screenAction = createScreenUserCardAction(userId);

  const copyAction = (
    id: UserCardActionId,
    label: string,
    value: string,
    toastMessage: string
  ): UserCardAction => ({
    id,
    label,
    icon: CopyIcon,
    copies: true,
    onSelect: async (event) => {
      event.stopPropagation();
      try {
        await navigator.clipboard.writeText(value);
      } catch (error) {
        toast.failure(t('coreUi.copyFailed'));
        throw error;
      }
      toast.success(toastMessage);
    },
  });

  const openDirectMessage = async (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const recipientId = userId();
    if (!recipientId) return;
    await openDm(recipientId, { preferNewSplit: event.shiftKey });
  };

  // Demo only: the page's call agent is called like a person (the DM, started
  // as its Call button starts it), with or without the demo's tools.
  const callUser = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const recipientId = userId();
    if (!recipientId || !callPerson) return;
    fireAndForget(
      callPerson(recipientId, { preferNewSplit: event.shiftKey }),
      'demo-call-person'
    );
  };

  const openTaskComposer = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const assigneeId = userId();
    if (!assigneeId) return;
    popoverSplit({
      type: 'component',
      id: 'task-compose',
      params: { initialAssigneeIds: [assigneeId] },
    });
  };

  return createMemo(() => {
    const { displayName, email } = target();
    const actions: UserCardAction[] = [];
    // The call agent has no mailbox of its own to copy.
    const callable = DEMO_MODE && demoCallableUser(userId());

    // An agent teammate's profile (its dashboard) leads the card.
    const profileId = target().isDeleted
      ? undefined
      : agentProfile.profileOf(userId());
    if (profileId) {
      actions.push({
        id: 'open-profile',
        label: t('agentDashboards.openProfile'),
        icon: UserCircleIcon,
        onSelect: (event) => {
          event.preventDefault();
          event.stopPropagation();
          agentProfile.open(profileId, 'user-card', event);
        },
      });
    }

    if (email && !callable) {
      actions.push(
        copyAction(
          'copy-email',
          t('coreUi.copyEmail'),
          email,
          t('coreUi.emailCopied')
        )
      );
    }

    const name = copyableName(displayName, email);
    if (name) {
      actions.push(
        copyAction(
          'copy-name',
          t('coreUi.copyName'),
          name,
          t('coreUi.nameCopied')
        )
      );
    }

    const contact = contactAction();
    if (contact) actions.push(contact);

    const settings = settingsAction();
    if (settings) actions.push(settings);

    if (canDirectMessage() && userId() !== currentUserId()) {
      actions.push({
        id: 'dm',
        label: 'DM',
        icon: WideChat,
        onSelect: openDirectMessage,
      });
    }

    if (callPerson && callable && canTreatAsUser()) {
      actions.push({
        id: 'call',
        label: t('demo.callPersonAction'),
        icon: PhoneIcon,
        onSelect: callUser,
      });
    }

    const screen = screenAction();
    if (screen) actions.push(screen);

    if (canTreatAsUser()) {
      actions.push({
        id: 'assign-task',
        label: t('coreUi.assignTask'),
        icon: WideTask,
        onSelect: openTaskComposer,
      });
    }

    return actions;
  });
}

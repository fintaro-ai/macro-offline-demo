import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { setAgentSessionArchived } from '@queries/agent-session/entity-mutations';

export async function changeSessionArchiveState(
  sessionId: string,
  archived: boolean
): Promise<boolean> {
  try {
    await setAgentSessionArchived(sessionId, archived);
    toast.success(
      archived
        ? t('agentChat.sessionArchived')
        : t('agentChat.sessionUnarchived')
    );
    return true;
  } catch {
    toast.failure(
      archived ? t('agentChat.archiveFailed') : t('agentChat.unarchiveFailed')
    );
    return false;
  }
}

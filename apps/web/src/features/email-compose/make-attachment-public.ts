import { analytics } from '@app/lib/analytics';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { Telemetry } from '@macro-inc/observability';
import { ensureEmailAttachmentPublic } from '@queries/email/integration';

export const makeAttachmentPublic = async (attachmentId: string) => {
  const result = await ensureEmailAttachmentPublic(attachmentId);
  if (!result) return;
  if (!result.isErr()) {
    toast.success(t('emailCompose.publicNow'), {
      subtext: t('emailCompose.publicNowDetail'),
    });
    analytics.track('share_entity', {
      entityType: 'email_attachment',
      entityId: attachmentId,
      shareMethod: 'attachment_public',
      accessLevel: 'view',
    });
  } else {
    toast.alert(t('emailCompose.publicFailed'), {
      subtext: t('emailCompose.publicFailedDetail'),
    });
    Telemetry.error('Failed to make attachment public', {
      errors: JSON.stringify(result.error),
    });
  }
};

import { handleAiUsageLimitError } from '@app/features/paywall/ai-usage-limit-handling';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { type AiEditResult, requestAiEdit } from '@service-ai-editing/client';

export {
  cancelAiEdit,
  hasActiveAiEdit,
  requestAiEdit,
} from '@service-ai-editing/client';

/** Present edit failures at the document action boundary; cancellations stay silent. */
export function toastAiEditResult(result: AiEditResult): void {
  if (result.kind === 'usage-limit') {
    handleAiUsageLimitError(result.error);
    return;
  }
  if (result.kind === 'failed') toast.failure(t('docEditor.aiEditFailed'));
  if (result.kind === 'blocked') toast.failure(result.message);
}

export async function requestAiEditWithToast(
  args: Parameters<typeof requestAiEdit>[0],
  onSettled: () => void
): Promise<void> {
  try {
    toastAiEditResult(await requestAiEdit(args));
  } finally {
    onSettled();
  }
}

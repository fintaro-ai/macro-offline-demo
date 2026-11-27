import { notificationServiceClient } from '@service-notification/client';
import type { WebPushSubscriptionRequest } from '@service-notification/generated/schemas/webPushSubscriptionRequest';

export async function readBrowserPushPublicKey(): Promise<string | undefined> {
  const result = await notificationServiceClient.getVapidPublicKey();
  return result.isOk() ? result.value.publicKey : undefined;
}

export async function storeBrowserPushSubscription(
  body: WebPushSubscriptionRequest,
  signal: AbortSignal
): Promise<boolean> {
  return (
    await notificationServiceClient.putWebPushSubscription(body, signal)
  ).isOk();
}

export async function deleteBrowserPushSubscription(
  endpoint: string,
  signal: AbortSignal
): Promise<void> {
  const result = await notificationServiceClient.deleteWebPushSubscription(
    { endpoint },
    signal
  );
  if (
    result.isOk() ||
    result.error.every((error) => error.code === 'NOT_FOUND')
  )
    return;
  throw new Error('Unable to delete browser push subscription');
}

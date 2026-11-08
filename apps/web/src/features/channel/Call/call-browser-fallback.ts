import { t } from '@app/lib/i18n';
import { URL_PARAMS } from '@channel/Channel/link';
import { toast } from '@core/component/Toast/Toast';
import { isTauri } from '@core/util/platform';
import { buildSimpleEntityUrl } from '@core/util/url';
import { invoke } from '@tauri-apps/api/core';

/**
 * True when this webview cannot place calls. Ubuntu's WebKitGTK, which the
 * Linux desktop app renders with, ships without WebRTC: `RTCPeerConnection`
 * is missing even with `enable-webrtc` on, so a join gets a token and then
 * never reaches LiveKit.
 */
export function callsNeedBrowser(): boolean {
  return isTauri() && typeof globalThis.RTCPeerConnection === 'undefined';
}

/**
 * Opens the channel in the system browser, which joins via `?join_call=true`.
 * Goes through the opener plugin: `openExternalUrl` would route a Macro `/app`
 * link back into this webview and loop.
 */
export async function openCallInBrowser(channelId: string): Promise<void> {
  const url = buildSimpleEntityUrl(
    { type: 'channel', id: channelId },
    { [URL_PARAMS.joinCall]: 'true' }
  );
  await invoke('plugin:opener|open_url', { url });
  toast.success(t('calls.openedInBrowser'));
}

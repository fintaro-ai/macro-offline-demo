import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTauriNotificationInterface } from './notification';
import {
  HIDDEN_PREVIEW_TITLE,
  readHidePreviews,
  writeHidePreviews,
} from './notification-preview-setting';

type Event = 'click' | 'click_handled' | 'dismissed';

const mocks = vi.hoisted(() => ({
  invoke: vi.fn<(command: string, args?: unknown) => Promise<unknown>>(),
  osType: vi.fn(() => 'linux'),
  channels: [] as { onmessage: (event: Event) => void }[],
}));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: mocks.invoke,
  Channel: class {
    constructor(public onmessage: (event: Event) => void) {
      mocks.channels.push(this);
    }
  },
}));
vi.mock('@tauri-apps/plugin-os', () => ({ type: mocks.osType }));
vi.mock('@tauri-apps/plugin-notification', () => ({
  isPermissionGranted: async () => true,
  requestPermission: async () => 'granted',
  sendNotification: vi.fn(),
}));

const message = {
  title: 'Ada commented on Salary plan',
  notificationId: 'n-1',
  options: { body: 'Please keep this private', icon: 'icon.svg', silent: true },
  sender: { id: 'u-1', name: 'Ada' },
  conversation: { id: 'c-1', name: 'Salary plan' },
};

function setFocus(focused: boolean) {
  vi.spyOn(document, 'hasFocus').mockReturnValue(focused);
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(
    focused ? 'visible' : 'hidden'
  );
}

describe('desktop banners in background mode', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    mocks.channels.length = 0;
    mocks.osType.mockReturnValue('linux');
    mocks.invoke.mockResolvedValue('native-handle');
    setFocus(false);
  });

  it('shows no banner while the window is focused and visible', async () => {
    setFocus(true);
    const adapter = createTauriNotificationInterface(vi.fn());
    await expect(adapter.showNotification(message)).resolves.toBe(
      'not-granted'
    );
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it('shows a banner when the window is hidden or unfocused', async () => {
    const adapter = createTauriNotificationInterface(vi.fn());
    await adapter.showNotification(message);
    expect(mocks.invoke).toHaveBeenCalledWith(
      'send_linux_notification',
      expect.objectContaining({ notificationId: 'n-1', silent: true })
    );
  });

  it('shows only the sender when previews are hidden', async () => {
    writeHidePreviews(true);
    const adapter = createTauriNotificationInterface(vi.fn());
    await adapter.showNotification(message);
    const [, args] = mocks.invoke.mock.calls[0];
    expect(args).toMatchObject({ title: 'Ada', notificationId: 'n-1' });
    expect(args).toMatchObject({ body: undefined, icon: undefined });
    expect(JSON.stringify(args)).not.toContain('private');
    expect(JSON.stringify(args)).not.toContain('Salary');
  });

  it('uses a generic title when a hidden preview has no sender', async () => {
    writeHidePreviews(true);
    const adapter = createTauriNotificationInterface(vi.fn());
    await adapter.showNotification({ ...message, sender: undefined });
    const [, args] = mocks.invoke.mock.calls[0];
    expect(args).toMatchObject({ title: HIDDEN_PREVIEW_TITLE });
  });

  it('does not navigate again when native already opened the destination', async () => {
    const adapter = createTauriNotificationInterface(vi.fn());
    const handle = await adapter.showNotification(message);
    if (handle === 'not-granted' || handle === 'disabled-in-ui') {
      throw new Error('Expected delivery');
    }
    const clicked = vi.fn();
    handle.onClick(clicked);
    mocks.channels[0].onmessage('click_handled');
    handle.onClick(clicked);
    expect(clicked).not.toHaveBeenCalled();
  });
});

describe('hide previews setting', () => {
  beforeEach(() => localStorage.clear());

  it('is off by default and persists', () => {
    expect(readHidePreviews()).toBe(false);
    writeHidePreviews(true);
    expect(readHidePreviews()).toBe(true);
    writeHidePreviews(false);
    expect(readHidePreviews()).toBe(false);
  });
});

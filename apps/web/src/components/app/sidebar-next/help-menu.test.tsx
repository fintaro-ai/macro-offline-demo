import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { HelpMenu } from './help-menu';

const mocks = vi.hoisted(() => ({
  vendorLinks: true,
  channelId: undefined as string | undefined,
}));

vi.mock('@core/constant/featureFlags', () => ({
  get ENABLE_UPSTREAM_VENDOR_LINKS() {
    return mocks.vendorLinks;
  },
}));
vi.mock('@ui', async () => ({
  ...(await import('../../ui/utils/classname')),
  ...(await import('../../ui/components/Dropdown')),
}));
vi.mock('@app/features/video-tutorials/primitives/create-support-link', () => ({
  createSupportLink: () => ({
    channelId: () => mocks.channelId,
    open: vi.fn(),
  }),
}));

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn());
});
afterEach(() => {
  cleanup();
  mocks.vendorLinks = true;
  mocks.channelId = undefined;
  vi.unstubAllGlobals();
});

function openMenu() {
  fireEvent.keyDown(screen.getByRole('button', { name: 'Help' }), {
    key: 'Enter',
  });
}

it('lists the demo call and support email upstream', async () => {
  render(() => <HelpMenu />);
  openMenu();
  expect(await screen.findByText('Book a call')).toBeTruthy();
  expect(screen.getByText(/support@macro\.com/)).toBeTruthy();
});

it('leaves only the support channel when vendor links are disabled', async () => {
  mocks.vendorLinks = false;
  mocks.channelId = 'channel-1';
  render(() => <HelpMenu />);
  openMenu();
  expect(await screen.findByText('Message support')).toBeTruthy();
  expect(screen.queryByText('Book a call')).toBeNull();
  expect(screen.queryByText(/macro\.com/)).toBeNull();
});

it('hides the help button instead of opening an empty menu', () => {
  mocks.vendorLinks = false;
  render(() => <HelpMenu />);
  expect(screen.queryByRole('button', { name: 'Help' })).toBeNull();
});

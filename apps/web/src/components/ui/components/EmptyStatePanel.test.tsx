import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, expect, it, vi } from 'vitest';
import { EmptyStatePanel } from './EmptyStatePanel';

const flags = vi.hoisted(() => ({ vendorLinks: true }));
vi.mock('@core/constant/featureFlags', () => ({
  get ENABLE_UPSTREAM_VENDOR_LINKS() {
    return flags.vendorLinks;
  },
}));

afterEach(() => {
  cleanup();
  flags.vendorLinks = true;
});

it('shows the Documentation button upstream', () => {
  render(() => (
    <EmptyStatePanel
      title="No mail"
      documentationUrl="https://docs.example/x"
    />
  ));
  expect(screen.getByRole('button', { name: 'Documentation' })).toBeTruthy();
});

it('shows no Documentation button when vendor links are disabled', () => {
  flags.vendorLinks = false;
  render(() => (
    <EmptyStatePanel
      title="No mail"
      documentationUrl="https://docs.example/x"
    />
  ));
  expect(screen.getByText('No mail')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Documentation' })).toBeNull();
});

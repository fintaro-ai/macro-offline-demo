import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, expect, it, vi } from 'vitest';
import type { BillingContext } from '../context/billing-context';
import { BillingSettingsView } from './billing-settings';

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

const context = (): BillingContext => ({
  tier: () => 'premium',
  renewalDate: () => undefined,
  scheduledChange: () => undefined,
  hasPaid: () => true,
  aiUsageBilling: () => true,
  teamRole: () => undefined,
  teamSeatDescription: () => undefined,
  billedThroughTeam: () => false,
  isOwnerOrSolo: () => true,
  canManageSubscription: () => true,
  canChangePlan: () => true,
  changingPlan: () => false,
  checkout: async () => {},
  changePlan: async () => {},
  manage: async () => {},
});

it('links billing questions to upstream support by default', () => {
  render(() => <BillingSettingsView context={context()} />);
  expect(
    screen.getByRole('link', { name: /contact us/ }).getAttribute('href')
  ).toBe('mailto:support@macro.com');
});

it('keeps the billing page but drops the upstream support mailto', () => {
  flags.vendorLinks = false;
  render(() => <BillingSettingsView context={context()} />);
  expect(screen.getByRole('heading', { name: 'Billing' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: /contact us/ })).toBeNull();
  expect(screen.queryByText(/questions about billing/)).toBeNull();
});

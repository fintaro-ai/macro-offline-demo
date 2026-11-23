import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, expect, it, vi } from 'vitest';
import { RespondFooter } from './form-respond-page';

const flags = vi.hoisted(() => ({ vendorLinks: true }));
vi.mock('@core/constant/featureFlags', () => ({
  get ENABLE_UPSTREAM_VENDOR_LINKS() {
    return flags.vendorLinks;
  },
}));
// The page module wires the whole app; only its footer is under test.
vi.mock('@app/observability/flow', () => ({
  TraceFlow: () => null,
  usePending: () => {},
}));
vi.mock('@core/context/user', () => ({ useUserId: () => () => undefined }));
vi.mock('@solidjs/router', () => ({
  useNavigate: () => () => {},
  useSearchParams: () => [{}],
}));
vi.mock('./form-context-production', () => ({ createAppFormContext: vi.fn() }));
vi.mock('./sign-in-to-respond', () => ({ SignInToRespond: () => null }));
vi.mock('./views/form-page-view', () => ({
  FormLoadFailureView: () => null,
  FormSkeleton: () => null,
}));
vi.mock('./views/respond-view', () => ({ RespondView: () => null }));

afterEach(() => {
  cleanup();
  flags.vendorLinks = true;
});

it('offers the abuse report address upstream', () => {
  render(() => <RespondFooter />);
  const link = screen.getByRole('link', { name: 'Report this form' });
  expect(link.getAttribute('href')).toContain('mailto:abuse@macro.com');
});

it('keeps the password warning but drops the upstream abuse address', () => {
  flags.vendorLinks = false;
  render(() => <RespondFooter />);
  expect(screen.getByText(/Never submit passwords/)).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Report this form' })).toBeNull();
});

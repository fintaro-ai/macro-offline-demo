import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { Suspense } from 'solid-js';
import { afterEach, expect, it, vi } from 'vitest';
import { AboutWorkspaceDialog } from './AboutWorkspace';

vi.mock('@ui', () => {
  const Container = (props: import('solid-js').ParentProps) => (
    <div>{props.children}</div>
  );
  return {
    Button: (
      props: import('solid-js').JSX.ButtonHTMLAttributes<HTMLButtonElement>
    ) => <button {...props} />,
    Dialog: Object.assign(Container, {
      Title: Container,
      Description: Container,
    }),
    Panel: Object.assign(Container, {
      Header: Container,
      Body: Container,
      Footer: Container,
    }),
  };
});
const legal = vi.hoisted(() => ({
  imprint: 'https://operator.example/imprint' as string | undefined,
  openExternalUrl: vi.fn<(url: string) => void>(),
}));
vi.mock('@core/constant/legalLinks', () => ({
  TERMS_URL: 'https://operator.example/terms',
  PRIVACY_URL: 'https://operator.example/privacy',
  PRIVACY_CONTACT_EMAIL: undefined,
  get IMPRINT_URL() {
    return legal.imprint;
  },
}));
vi.mock('@core/util/url', () => ({
  openExternalUrl: legal.openExternalUrl,
}));
vi.mock('@core/util/platform', () => ({
  getNativeMobilePlatform: () => 'ios',
  isTauri: () => true,
}));

const fetchMock = vi.fn<typeof fetch>();
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
  legal.openExternalUrl.mockReset();
  legal.imprint = 'https://operator.example/imprint';
});

it('links the operator terms, privacy notice and imprint', () => {
  render(() => <AboutWorkspaceDialog open onOpenChange={() => {}} />);
  const expected = [
    ['Terms of use', 'https://operator.example/terms'],
    ['Privacy notice', 'https://operator.example/privacy'],
    ['Imprint', 'https://operator.example/imprint'],
  ];
  for (const [name, href] of expected) {
    const link = screen.getByRole('link', { name });
    expect(link.getAttribute('href')).toBe(href);
    fireEvent.click(link);
    expect(legal.openExternalUrl).toHaveBeenLastCalledWith(href);
  }
});

it('shows no imprint link when the operator sets none', () => {
  legal.imprint = undefined;
  render(() => <AboutWorkspaceDialog open onOpenChange={() => {}} />);
  expect(screen.getByRole('link', { name: 'Privacy notice' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Imprint' })).toBeNull();
});

it.each(['LICENSE.txt', 'THIRD-PARTY-LICENSES.md'])(
  'reads %s on mobile without navigating away from the app',
  async (file) => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(
      new Response('Complete license content <script>literal</script>')
    );
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(() => <AboutWorkspaceDialog open onOpenChange={() => {}} />);
    fireEvent.click(
      document.querySelector<HTMLAnchorElement>(`a[href$="${file}"]`)!
    );
    expect(
      await screen.findByText(
        'Complete license content <script>literal</script>'
      )
    ).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      `${import.meta.env.BASE_URL}${file}`
    );
    expect(open).not.toHaveBeenCalled();
    expect(document.querySelector('script')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Source code of this version')).toBeTruthy();
  }
);

it('keeps the dialog usable when a license cannot be loaded', async () => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockResolvedValue(new Response('missing', { status: 404 }));
  render(() => <AboutWorkspaceDialog open onOpenChange={() => {}} />);
  fireEvent.click(
    document.querySelector<HTMLAnchorElement>('a[href$="LICENSE.txt"]')!
  );
  expect(await screen.findByRole('alert')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByText('Source code of this version')).toBeTruthy();
});

it('keeps Back and Close available while the license is loading', async () => {
  const request = Promise.withResolvers<Response>();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReturnValue(request.promise);
  render(() => (
    <Suspense fallback={<p>Outer loading</p>}>
      <AboutWorkspaceDialog open onOpenChange={() => {}} />
    </Suspense>
  ));
  fireEvent.click(
    document.querySelector<HTMLAnchorElement>('a[href$="LICENSE.txt"]')!
  );
  expect(await screen.findByRole('status')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  expect(screen.queryByText('Outer loading')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  request.resolve(new Response('Late license'));
  expect(screen.getByText('Source code of this version')).toBeTruthy();
  expect(screen.queryByText('Late license')).toBeNull();
});

import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublicPageSection } from './public-page-section';

afterEach(cleanup);

const URL_TEXT = 'https://demo.example/app/#/shared/abc';

describe('PublicPageSection', () => {
  it('shows the link, who it is for and what it holds', () => {
    render(() => (
      <PublicPageSection
        url={URL_TEXT}
        onCopy={async () => true}
        onOpen={vi.fn()}
      />
    ));
    expect(screen.getByRole('heading', { name: 'Public page' })).toBeTruthy();
    expect(screen.getByText('View only')).toBeTruthy();
    const field = screen.getByLabelText('Public page link') as HTMLInputElement;
    expect(field.value).toBe(URL_TEXT);
    expect(field.readOnly).toBe(true);
    expect(screen.getByText(/no personal data/)).toBeTruthy();
  });

  it('copies the link from its button', async () => {
    const onCopy = vi.fn(async () => true);
    render(() => (
      <PublicPageSection url={URL_TEXT} onCopy={onCopy} onOpen={vi.fn()} />
    ));
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(onCopy).toHaveBeenCalledTimes(1);
  });

  it('opens the page from its button', () => {
    const onOpen = vi.fn();
    render(() => (
      <PublicPageSection
        url={URL_TEXT}
        onCopy={async () => true}
        onOpen={onOpen}
      />
    ));
    fireEvent.click(screen.getByRole('button', { name: 'Open page' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

import { render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it } from 'vitest';
import BrandMark, { BrandWordmark } from './brand-mark';
import { setAppliedIdentity } from './identity';

const titled = (fill: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40"><title>KIRA</title><path fill="${fill}" d="M0 0h120v40H0z"/></svg>`;

const KIRA = {
  kitId: 'kira',
  appName: 'Kira Secure Suite',
  icon: { svg: titled('currentColor') },
  wordmark: { svg: titled('#272F3C') },
  inverted: { svg: titled('#FFFFFF') },
  headingFamily: 'Inter',
};

afterEach(() => setAppliedIdentity(undefined));

describe('the applied kit in the app', () => {
  it("names a wordmark file by the app's name, without a tooltip of its own", () => {
    setAppliedIdentity(KIRA);
    const { container } = render(() => <BrandWordmark />);
    expect(container.querySelector('title')).toBeNull();
    // The light and the dark file; the theme hides one of them.
    expect(screen.getAllByRole('img', { name: KIRA.appName })).toHaveLength(2);
  });

  it('leaves the square mark to the label beside it', () => {
    setAppliedIdentity(KIRA);
    const { container } = render(() => <BrandMark class="size-9" />);
    expect(container.querySelector('svg path')).not.toBeNull();
    expect(container.querySelector('title')).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
  });
});

import { cleanup, render, screen } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { GuestPageState } from './guest-page-state';

afterEach(cleanup);

it('tells a guest a closed event is not bookable and leads to the other events', async () => {
  const user = userEvent.setup();
  const onShowEvents = vi.fn();
  render(() => (
    <GuestPageState bare kind="closed" onShowEvents={onShowEvents} />
  ));
  expect(screen.getByRole('alert').textContent).toContain(
    'This event is not open for booking'
  );
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Show all events' }));
  expect(onShowEvents).toHaveBeenCalledTimes(1);
});

it('offers a retry only when the page could not load', async () => {
  const user = userEvent.setup();
  const onRetry = vi.fn();
  render(() => <GuestPageState bare kind="unavailable" onRetry={onRetry} />);
  expect(screen.queryByRole('button', { name: 'Show all events' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

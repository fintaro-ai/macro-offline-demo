import { describe, expect, it } from 'vitest';
import { bookingPath, type ProfileLike, presetTarget } from './presets';

const event = (slug: string, mode = 'individual', isEnabled = true) => ({
  slug,
  mode,
  enabled: isEnabled,
  title: slug,
});

const PROFILES: ProfileLike[] = [
  {
    id: 'p-own',
    owner: 'user-1',
    eventTypes: [
      event('off', 'individual', false),
      event('intro-call'),
      event('customer-check-in'),
    ],
  },
  {
    id: 'p-team',
    owner: 'team:t1',
    eventTypes: [event('sales-demo', 'roundRobin')],
  },
];

describe('presetTarget', () => {
  it('opens the viewer’s first enabled event type for the individual variant', () => {
    expect(presetTarget('individual', PROFILES, 'user-1')).toEqual({
      profileId: 'p-own',
      slug: 'intro-call',
    });
  });

  it('opens the round robin event type for the team variant', () => {
    expect(presetTarget('team', PROFILES, 'user-1')).toEqual({
      profileId: 'p-team',
      slug: 'sales-demo',
    });
  });

  it('prefers a customer event type for the portal variant', () => {
    expect(presetTarget('portal', PROFILES, 'user-1')).toEqual({
      profileId: 'p-own',
      slug: 'customer-check-in',
    });
  });

  it('falls back to the team profile when no event type is round robin', () => {
    const profiles: ProfileLike[] = [
      PROFILES[0],
      {
        id: 'p-team',
        owner: 'team:t1',
        eventTypes: [event('panel', 'collective')],
      },
    ];
    expect(presetTarget('team', profiles, 'user-1')).toEqual({
      profileId: 'p-team',
      slug: 'panel',
    });
  });

  it('opens the team’s collective event type for the collective variant', () => {
    const profiles: ProfileLike[] = [
      PROFILES[0],
      {
        id: 'p-team',
        owner: 'team:t1',
        eventTypes: [
          event('sales-demo', 'roundRobin'),
          event('off-panel', 'collective', false),
          event('lena-and-jonas', 'collective'),
        ],
      },
    ];
    expect(presetTarget('collective', profiles, 'user-1')).toEqual({
      profileId: 'p-team',
      slug: 'lena-and-jonas',
    });
    expect(presetTarget('collective', PROFILES, 'user-1')).toBeUndefined();
  });

  it('answers nothing when the world has no matching link', () => {
    expect(
      presetTarget('individual', PROFILES, 'someone-else')
    ).toBeUndefined();
    expect(presetTarget('team', [PROFILES[0]], 'user-1')).toBeUndefined();
  });
});

describe('bookingPath', () => {
  it('builds the public booking route with or without an event type', () => {
    expect(bookingPath({ profileId: 'p 1', slug: 'intro-call' })).toBe(
      '/book/p%201/intro-call'
    );
    expect(bookingPath({ profileId: 'p1' })).toBe('/book/p1');
  });
});

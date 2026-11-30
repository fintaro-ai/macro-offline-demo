import { describe, expect, it } from 'vitest';
import { parseBookingUrl } from '../nodes/BookingLinkMentionNode';

describe('booking links after the domain migration', () => {
  it.each(['workspace.fintaro.ai', 'macro.fintaro.ai', 'macro.servas.ai'])(
    'imports a booking link from %s',
    (host) => {
      expect(parseBookingUrl(`https://${host}/app/book/profile/30min`)).toEqual(
        {
          profileId: 'profile',
          slug: '30min',
        }
      );
    }
  );

  it.each([
    'https://macro.fintaro.ai.evil.example',
    'https://macro.servas.ai:8443',
    'http://macro.fintaro.ai',
  ])('keeps %s as an external link', (origin) => {
    expect(parseBookingUrl(`${origin}/app/book/profile/30min`)).toBeNull();
  });

  it('keeps credential-bearing app URLs external', () => {
    const url = new URL('https://workspace.fintaro.ai/app/book/profile/30min');
    url.username = 'user';
    expect(parseBookingUrl(url.toString())).toBeNull();
  });
});

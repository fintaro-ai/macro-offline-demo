import { describe, expect, it } from 'vitest';
import { ALPENBLICK_PACK } from '../seed/world/alpenblick';
import { KIRA_PACK } from '../seed/world/kira';
import type { DemoSession } from './types';
import { remapSession, remapUserId } from './world-pack';

const byKey = (pack: typeof KIRA_PACK, key: string) =>
  [...pack.people, pack.newHire].find((person) => person.key === key)!;

describe('remapUserId', () => {
  it('keeps the seat of a person both packs have', () => {
    const lena = ALPENBLICK_PACK.people[0]!;
    expect(remapUserId(lena.userId, ALPENBLICK_PACK, KIRA_PACK)).toBe(
      KIRA_PACK.people[0]!.userId
    );
    expect(
      remapUserId(KIRA_PACK.people[0]!.userId, KIRA_PACK, ALPENBLICK_PACK)
    ).toBe(lena.userId);
  });

  it('moves a stand-in key onto the person that plays it', () => {
    for (const [seedKey, kiraKey] of Object.entries(KIRA_PACK.aliases)) {
      const from = byKey(ALPENBLICK_PACK, seedKey);
      expect(remapUserId(from.userId, ALPENBLICK_PACK, KIRA_PACK)).toBe(
        byKey(KIRA_PACK, kiraKey).userId
      );
    }
  });

  it('seats an unknown user as the signed-in user', () => {
    expect(
      remapUserId('macro|someone@else.example', ALPENBLICK_PACK, KIRA_PACK)
    ).toBe(KIRA_PACK.people[0]!.userId);
  });

  it('returns to the same seat on the way back', () => {
    for (const person of KIRA_PACK.people) {
      const there = remapUserId(person.userId, KIRA_PACK, ALPENBLICK_PACK);
      const back = remapUserId(there, ALPENBLICK_PACK, KIRA_PACK);
      expect(KIRA_PACK.people.map((p) => p.userId)).toContain(back);
    }
  });
});

describe('remapSession', () => {
  it('moves the user and keeps the rest of the session', () => {
    const session = {
      userId: ALPENBLICK_PACK.people[0]!.userId,
      email: 'x',
    } as unknown as DemoSession;
    const next = remapSession(session, ALPENBLICK_PACK, KIRA_PACK)!;
    expect(next.userId).toBe(KIRA_PACK.people[0]!.userId);
    expect((next as unknown as { email: string }).email).toBe('x');
  });

  it('leaves a signed-out session alone', () => {
    expect(remapSession(undefined, ALPENBLICK_PACK, KIRA_PACK)).toBeUndefined();
  });
});

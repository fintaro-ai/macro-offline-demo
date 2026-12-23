import { describe, expect, it } from 'vitest';
import {
  APPROACHES_BETWEEN_MISSES,
  CALM_TYPING_FACTOR,
  createRandom,
  expectedTypingMs,
  fieldTakesSlips,
  type Keystroke,
  mistakesAllowed,
  neighbourKey,
  planMiss,
  planTyping,
  SHORTEST_TEXT_WITH_SLIPS,
  seedOf,
  typedText,
  typingMs,
  USUAL_TYPING_FACTOR,
} from './human';

const REPLY =
  'Guten Tag Frau Berger, vielen Dank für Ihre Nachricht. Das Angebot für Donautal sende ich Ihnen heute noch zu.';

function slipsOf(plan: readonly Keystroke[]) {
  return plan.filter((stroke) => stroke.kind === 'slip');
}

/** A plan with slips, found by trying seeds in order: the same every run. */
function planWithSlips(text: string) {
  for (let seed = 1; seed < 200; seed++) {
    const plan = planTyping(text, { random: createRandom(seed), slips: true });
    if (slipsOf(plan).length > 0) return { plan, seed };
  }
  throw new Error('no seed slips');
}

describe('createRandom', () => {
  it('gives the same numbers for the same seed', () => {
    const one = createRandom(42);
    const two = createRandom(42);

    expect([one(), one(), one()]).toEqual([two(), two(), two()]);
  });

  it('gives other numbers for another seed, all in [0, 1)', () => {
    const one = createRandom(1);
    const two = createRandom(2);

    expect(one()).not.toBe(two());
    for (let count = 0; count < 500; count++) {
      const number = one();
      expect(number).toBeGreaterThanOrEqual(0);
      expect(number).toBeLessThan(1);
    }
  });
});

describe('seedOf', () => {
  it('is the same for the same chapter and base, and another for another', () => {
    expect(seedOf('kalender', 7)).toBe(seedOf('kalender', 7));
    expect(seedOf('kalender', 7)).not.toBe(seedOf('e-mail', 7));
    expect(seedOf('kalender', 7)).not.toBe(seedOf('kalender', 8));
  });
});

describe('mistakesAllowed', () => {
  const usual = {
    speed: 1,
    fast: false,
    reducedMotion: false,
    disabled: false,
  };

  it('plays mistakes at reading speeds', () => {
    expect(mistakesAllowed(usual)).toBe(true);
    expect(mistakesAllowed({ ...usual, speed: 0.5 })).toBe(true);
    expect(mistakesAllowed({ ...usual, speed: 2 })).toBe(true);
  });

  it('plays none above 2x, with ?demo-fast, without motion, or switched off', () => {
    expect(mistakesAllowed({ ...usual, speed: 2.5 })).toBe(false);
    expect(mistakesAllowed({ ...usual, speed: 6 })).toBe(false);
    expect(mistakesAllowed({ ...usual, fast: true })).toBe(false);
    expect(mistakesAllowed({ ...usual, reducedMotion: true })).toBe(false);
    expect(mistakesAllowed({ ...usual, disabled: true })).toBe(false);
  });
});

describe('planMiss', () => {
  const small = { left: 600, top: 300, width: 24, height: 24 };
  const aim = { x: 612, y: 312 };
  const from = { x: 200, y: 500 };
  const always = () => 0;

  it('lands beside a small target, never on it', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const miss = planMiss({
        from,
        aim,
        target: small,
        sinceLastMiss: APPROACHES_BETWEEN_MISSES,
        random: createRandom(seed),
      });
      if (!miss) continue;

      const { x, y } = miss.point;
      const onTarget =
        x >= small.left &&
        x <= small.left + small.width &&
        y >= small.top &&
        y <= small.top + small.height;
      expect(onTarget).toBe(false);
      // Beside it: a correction of a few pixels, not a second flight.
      expect(Math.hypot(x - aim.x, y - aim.y)).toBeLessThan(48);
      expect(miss.noticeMs).toBeGreaterThanOrEqual(170);
      expect(miss.noticeMs).toBeLessThan(300);
    }
  });

  it('misses a small target now and then, not most of the time', () => {
    let misses = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const miss = planMiss({
        from,
        aim,
        target: small,
        sinceLastMiss: APPROACHES_BETWEEN_MISSES,
        random: createRandom(seed),
      });
      if (miss) misses += 1;
    }
    expect(misses).toBeGreaterThan(40);
    expect(misses).toBeLessThan(130);
  });

  it('never misses twice in a row', () => {
    expect(
      planMiss({ from, aim, target: small, sinceLastMiss: 0, random: always })
    ).toBeUndefined();
    expect(
      planMiss({
        from,
        aim,
        target: small,
        sinceLastMiss: APPROACHES_BETWEEN_MISSES - 1,
        random: always,
      })
    ).toBeUndefined();
  });

  it('never misses a large target nearby', () => {
    const large = { left: 300, top: 300, width: 400, height: 200 };
    expect(
      planMiss({
        from: { x: 280, y: 500 },
        aim: { x: 500, y: 400 },
        target: large,
        sinceLastMiss: 99,
        random: always,
      })
    ).toBeUndefined();
  });

  it('can end a long flight beside a larger target', () => {
    const button = { left: 1100, top: 100, width: 120, height: 40 };
    const miss = planMiss({
      from: { x: 100, y: 700 },
      aim: { x: 1160, y: 120 },
      target: button,
      sinceLastMiss: 99,
      random: always,
    });

    expect(miss).toBeDefined();
    expect(miss?.point.x).toBeGreaterThan(1160);
  });

  it('plans the same miss for the same seed', () => {
    const input = { from, aim, target: small, sinceLastMiss: 99 };
    for (let seed = 1; seed <= 50; seed++) {
      expect(planMiss({ ...input, random: createRandom(seed) })).toEqual(
        planMiss({ ...input, random: createRandom(seed) })
      );
    }
  });
});

describe('planTyping', () => {
  it('spells the text exactly, with and without slips, for every seed', () => {
    for (let seed = 1; seed <= 300; seed++) {
      for (const slips of [false, true]) {
        const plan = planTyping(REPLY, { random: createRandom(seed), slips });
        const keys = plan
          .filter((stroke) => stroke.kind === 'key')
          .map((stroke) => stroke.character)
          .join('');

        expect(keys).toBe(REPLY);
        expect(typedText(plan)).toBe(REPLY);
        expect(typedText(plan, 'Betreff: ')).toBe(`Betreff: ${REPLY}`);
      }
    }
  });

  it('plays no slip when slips are off', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const plan = planTyping(REPLY, {
        random: createRandom(seed),
        slips: false,
      });
      expect(slipsOf(plan)).toHaveLength(0);
    }
  });

  it('slips sparingly: at most two in a text, and not in every text', () => {
    let texts = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const plan = planTyping(REPLY, {
        random: createRandom(seed),
        slips: true,
      });
      const count = slipsOf(plan).length;
      expect(count).toBeLessThanOrEqual(2);
      if (count > 0) texts += 1;
    }
    expect(texts).toBeGreaterThan(40);
    expect(texts).toBeLessThan(190);
  });

  it('slips only in the middle of a word, on the key beside the right one', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const plan = planTyping(REPLY, {
        random: createRandom(seed),
        slips: true,
      });
      let typed = '';
      for (const stroke of plan) {
        if (stroke.kind === 'key') {
          typed += stroke.character;
          continue;
        }
        const right = REPLY[typed.length] ?? '';
        expect(stroke.wrong).not.toBe(right);
        expect(stroke.wrong).toMatch(/^\p{L}$/u);
        expect(REPLY[typed.length - 1]).toMatch(/\p{L}/u);
        expect(REPLY[typed.length - 2]).toMatch(/\p{L}/u);
        expect(REPLY[typed.length + 1]).toMatch(/\p{L}/u);
        // What it typed on before noticing is the text's next character.
        if (stroke.carried) {
          expect(stroke.carried).toBe(REPLY[typed.length + 1]);
        }
        expect(stroke.noticeMs).toBeGreaterThanOrEqual(230);
      }
    }
  });

  it('never slips in a very short text', () => {
    const short = 'Donautal AG';
    expect(short.length).toBeLessThan(SHORTEST_TEXT_WITH_SLIPS);
    for (let seed = 1; seed <= 300; seed++) {
      const plan = planTyping(short, {
        random: createRandom(seed),
        slips: true,
      });
      expect(slipsOf(plan)).toHaveLength(0);
    }
  });

  it('never slips on digits, punctuation or a word boundary', () => {
    const text = '14:30 Uhr, 12.03.2027 - Nr. 4711 / A1 B2 C3 D4 E5';
    for (let seed = 1; seed <= 300; seed++) {
      const plan = planTyping(text, {
        random: createRandom(seed),
        slips: true,
      });
      expect(slipsOf(plan)).toHaveLength(0);
    }
  });

  it('plans the same keys and pauses for the same seed', () => {
    const { seed } = planWithSlips(REPLY);
    const again = planTyping(REPLY, {
      random: createRandom(seed),
      slips: true,
    });

    expect(again).toEqual(planWithSlips(REPLY).plan);
  });

  it('types in bursts: quick inside a word, slower between words and after a sentence', () => {
    const plan = planTyping('Guten Tag. Danke sehr', {
      random: createRandom(3),
      slips: false,
    });
    const pause = (index: number) => {
      const stroke = plan[index];
      return stroke?.kind === 'key' ? stroke.afterMs : 0;
    };

    // "u" inside a word, the space after "Guten", the full stop.
    expect(pause(1)).toBeLessThan(42 * USUAL_TYPING_FACTOR);
    expect(pause(5)).toBeGreaterThanOrEqual(55 * USUAL_TYPING_FACTOR);
    expect(pause(9)).toBeGreaterThanOrEqual(170 * USUAL_TYPING_FACTOR);
  });

  it('types a sentence at a pace one can read along: 50 to 90 ms a key', () => {
    let total = 0;
    for (let seed = 1; seed <= 50; seed++) {
      total += typingMs(
        planTyping(REPLY, { random: createRandom(seed), slips: false })
      );
    }
    const perKey = total / 50 / REPLY.length;
    expect(perKey).toBeGreaterThan(50);
    expect(perKey).toBeLessThan(90);
  });

  it('is estimated close to what it plays', () => {
    for (const pace of [undefined, 'calm'] as const) {
      let total = 0;
      for (let seed = 1; seed <= 100; seed++) {
        total += typingMs(
          planTyping(REPLY, { random: createRandom(seed), slips: false, pace })
        );
      }
      const ratio = total / 100 / expectedTypingMs(REPLY, pace);
      expect(ratio).toBeGreaterThan(0.95);
      expect(ratio).toBeLessThan(1.05);
    }
  });

  it('costs about half a second a slip', () => {
    const { plan, seed } = planWithSlips(REPLY);
    const clean = planTyping(REPLY, {
      random: createRandom(seed),
      slips: false,
    });
    const extra = typingMs(plan) - typingMs(clean);

    expect(Math.abs(extra)).toBeLessThan(slipsOf(plan).length * 1200 + 600);
  });
});

describe('planTyping at the quick pace', () => {
  it('spells the text in one go, without a wrong key', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const plan = planTyping('@technik', {
        random: createRandom(seed),
        slips: true,
        pace: 'quick',
      });
      expect(slipsOf(plan)).toHaveLength(0);
      expect(typedText(plan)).toBe('@technik');
      expect(typingMs(plan)).toBeLessThan(150);
    }
  });
});

describe('planTyping at the swift pace', () => {
  it('writes a sentence in less than half the usual time, without a slip', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const options = { random: createRandom(seed), slips: true };
      const plan = planTyping(REPLY, { ...options, pace: 'swift' });
      expect(slipsOf(plan)).toHaveLength(0);
      expect(typedText(plan)).toBe(REPLY);
    }
    expect(expectedTypingMs(REPLY, 'swift')).toBeLessThan(
      expectedTypingMs(REPLY) / 2
    );
  });
});

describe('planTyping at the calm pace', () => {
  const calm = (seed: number, slips = true) =>
    planTyping(REPLY, { random: createRandom(seed), slips, pace: 'calm' });

  it('spells the text exactly and never slips, even with slips on', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const plan = calm(seed);
      expect(slipsOf(plan)).toHaveLength(0);
      expect(typedText(plan)).toBe(REPLY);
    }
  });

  it('types clearly slower than the usual pace, but not twice as slow', () => {
    let brisk = 0;
    let slow = 0;
    for (let seed = 1; seed <= 50; seed++) {
      brisk += typingMs(
        planTyping(REPLY, { random: createRandom(seed), slips: false })
      );
      slow += typingMs(calm(seed));
    }
    expect(slow / brisk).toBeGreaterThan(1.4);
    expect(slow / brisk).toBeLessThan(2);
  });

  it('thinks before more words than the usual pace', () => {
    // A pause after a space longer than the longest plain one (55 + 60 ms).
    const thoughts = (plan: readonly Keystroke[], factor: number) =>
      plan.filter(
        (stroke, index) =>
          stroke.kind === 'key' &&
          stroke.character === ' ' &&
          index > 0 &&
          stroke.afterMs > 115 * factor
      ).length;
    let brisk = 0;
    let slow = 0;
    for (let seed = 1; seed <= 100; seed++) {
      brisk += thoughts(
        planTyping(REPLY, { random: createRandom(seed), slips: false }),
        USUAL_TYPING_FACTOR
      );
      slow += thoughts(calm(seed), CALM_TYPING_FACTOR);
    }
    expect(slow).toBeGreaterThan(brisk * 1.5);
  });
});

describe('neighbourKey', () => {
  it('takes the key beside it on the row, in the same case', () => {
    expect(neighbourKey('q', 'qwertz', () => 0)).toBe('w');
    expect(neighbourKey('E', 'qwertz', () => 0)).toBe('W');
    expect(neighbourKey('e', 'qwertz', () => 0.99)).toBe('r');
    expect(neighbourKey('t', 'qwertz', () => 0.99)).toBe('z');
    expect(neighbourKey('t', 'qwerty', () => 0.99)).toBe('y');
  });

  it('has none for what is not a letter key of the rows', () => {
    expect(neighbourKey('ä', 'qwertz', () => 0)).toBeUndefined();
    expect(neighbourKey('7', 'qwertz', () => 0)).toBeUndefined();
    expect(neighbourKey(' ', 'qwertz', () => 0)).toBeUndefined();
  });
});

describe('fieldTakesSlips', () => {
  it('lets a plain text field and an editor take slips', () => {
    expect(fieldTakesSlips({ completes: false })).toBe(true);
    expect(
      fieldTakesSlips({ type: 'text', name: 'title', completes: false })
    ).toBe(true);
  });

  it('keeps slips out of passwords, codes, addresses and numbers', () => {
    for (const type of [
      'password',
      'email',
      'url',
      'tel',
      'number',
      'search',
    ]) {
      expect(fieldTakesSlips({ type, completes: false })).toBe(false);
    }
    expect(
      fieldTakesSlips({ autocomplete: 'current-password', completes: false })
    ).toBe(false);
    expect(
      fieldTakesSlips({ autocomplete: 'one-time-code', completes: false })
    ).toBe(false);
    expect(fieldTakesSlips({ name: 'Passwort', completes: false })).toBe(false);
    expect(fieldTakesSlips({ name: 'api-token', completes: false })).toBe(
      false
    );
  });

  it('keeps slips out of fields that search or complete while typing', () => {
    expect(fieldTakesSlips({ type: 'text', completes: true })).toBe(false);
  });
});

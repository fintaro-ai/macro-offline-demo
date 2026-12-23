/**
 * How the figure comes on stage when a show begins: it shoots up from below,
 * turning, lands, opens its eyes, and the mark on its chest lights up. Then
 * it introduces itself. Pure, and a function of time only.
 */
import { easeInOut, easeLand, easeOut, partOf } from './transitions';

export type Arrival = {
  /** How far below its place it still is, as a share of the window's height. */
  below: number;
  /** How far it is turned around itself, in radians. */
  spin: number;
  /** Its face, and the mark on its chest, from dark to lit: 0 to 1. */
  wake: number;
  lit: number;
  /** The beam that runs over the mark, 0 to 1. */
  shine: number;
};

/** The first line waits until the figure looks at the viewer. */
export const ARRIVAL_MS = 1150;

const TURNS = 2;
const RISE = { from: 0, ms: 820 };
const SPIN = { from: 0, ms: 1080 };
const WAKE = { from: 860, ms: 240 };
const LIT = { from: 1040, ms: 420 };
const SHINE = { from: 1240, ms: 900 };

/** The figure at home: nothing of the arrival is left. */
export const ARRIVED: Arrival = {
  below: 0,
  spin: 0,
  wake: 1,
  lit: 1,
  shine: 1,
};

/** The arrival `ms` after the show began. */
export function arrivalAt(ms: number): Arrival {
  const at = (part: { from: number; ms: number }) =>
    partOf(ms, part.from, part.ms);
  return {
    below: 1 - easeLand(at(RISE)),
    spin: TURNS * 2 * Math.PI * (1 - easeOut(at(SPIN))),
    wake: easeOut(at(WAKE)),
    lit: easeInOut(at(LIT)),
    shine: easeInOut(at(SHINE)),
  };
}

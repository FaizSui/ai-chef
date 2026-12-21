// The rules for the four medals. Everyone who finishes a step gets at least
// bronze, and the "for me" buttons can earn silver, so nobody is shut out.

import { GOALS } from './guide.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Kept the boil gentle: how many times did the pot spit? */
/** Kept the boil gentle. Gold means it never got wild: turning down before it boils over, since bubbles lag behind the knob. */
export function flameMedal({ spills, helped, wild = 0, slips = 0 }) {
  // seconds of wild bubbles after it first boiled, and times it slipped out of gentle
  const calm = wild < 0.25 && slips === 0;
  const grade = helped ? 'silver' : spills === 0 && calm ? 'gold' : spills <= 3 ? 'silver' : 'bronze';
  return { grade, note: helped ? 'With help' : spills ? plural(spills, 'spill') : calm ? 'Steady and gentle' : slips ? 'Slipped out of gentle' : 'Got wild, no spills' };
}

// The bar and the medal must agree even when the displayed degrees round up.
export function timingZone({ band, near }, middle) {
  const inside = ([low, high]) => middle >= low && middle <= high;
  return inside(band) ? 'gold' : inside(near) ? 'silver' : 'out';
}

const RANK = { gold: 2, silver: 1, out: 0 };
const WORD = { gold: 'gold', silver: 'close', out: 'off' };
/** Two timings: out of the pot, then out of the ice. The medal is the weaker of the two. */
export function timingMedal({ goal, right, liftF, ice = 'gold' }) {
  const lift = timingZone(GOALS[goal], liftF);
  const zone = RANK[ice] < RANK[lift] ? ice : lift;
  const grade = right && zone !== 'out' ? zone : 'bronze';
  return { grade, note: `Pot ${WORD[lift]}, ice ${WORD[ice]}` };
}

/**
 * Drew a straight line down the egg. `bend` is how far the drawn line strays from
 * a straight one between its two ends, as a fraction of the egg's width.
 */
export function sliceMedal({ bend = 0, helped }) {
  if (helped) return { grade: 'silver', note: 'With help' };
  const grade = bend <= 0.035 ? 'gold' : bend <= 0.09 ? 'silver' : 'bronze';
  return { grade, note: grade === 'gold' ? 'Straight cut' : grade === 'silver' ? 'A little wobbly' : 'Wobbly cut' };
}

/** How far a drawn path strays from the straight line between its ends, in the same units as the points. */
export function bendOf(points) {
  const [ax, ay] = points[0];
  const [bx, by] = points[points.length - 1];
  const length = Math.hypot(bx - ax, by - ay) || 1;
  return points.reduce((most, [x, y]) => Math.max(most, Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length), 0);
}

/** Peeled it in as few swipes as possible. (Not a medal any more; kept for reference.) */
export function peelMedal({ swipes, helped }) {
  const grade = helped ? 'silver' : swipes <= 3 ? 'gold' : swipes <= 6 ? 'silver' : 'bronze';
  return { grade, note: helped ? 'With help' : plural(swipes, 'swipe') };
}

export const MEDALS = [
  { id: 'pour', name: 'Pour' },
  { id: 'flame', name: 'Flame' },
  { id: 'timing', name: 'Timing' },
  { id: 'slice', name: 'Slice' },
];
export const allGold = (won) => MEDALS.every(({ id }) => won[id]?.grade === 'gold');

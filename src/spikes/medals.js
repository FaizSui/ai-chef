// The rules for the four medals. Everyone who finishes a step gets at least
// bronze, and the "for me" buttons can earn silver, so nobody is shut out.

import { GOALS } from './guide.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Kept the boil gentle: how many times did the pot spit? */
/** Kept the boil gentle. Gold means it never got wild: turning down before it boils over, since bubbles lag behind the knob. */
export function flameMedal({ spills, helped, wild = 0 }) {
  const calm = wild < 0.25; // seconds of wild bubbles after it first boiled
  const grade = helped ? 'silver' : spills === 0 && calm ? 'gold' : spills <= 3 ? 'silver' : 'bronze';
  return { grade, note: helped ? 'With help' : spills ? plural(spills, 'spill') : calm ? 'Never wild' : 'Got wild, no spills' };
}

// The bar and the medal must agree even when the displayed degrees round up.
export function timingZone({ band, near }, middle) {
  const inside = ([low, high]) => middle >= low && middle <= high;
  return inside(band) ? 'gold' : inside(near) ? 'silver' : 'out';
}

export function timingMedal({ goal, right, liftF }) {
  const lift = timingZone(GOALS[goal], liftF);
  const grade = right && lift !== 'out' ? lift : 'bronze';
  return { grade, note: grade === 'gold' ? 'Right on time' : grade === 'silver' ? 'Close' : 'Outside the target' };
}

/** Peeled it in as few swipes as possible. */
export function peelMedal({ swipes, helped }) {
  const grade = helped ? 'silver' : swipes <= 3 ? 'gold' : swipes <= 6 ? 'silver' : 'bronze';
  return { grade, note: helped ? 'With help' : plural(swipes, 'swipe') };
}

export const MEDALS = [
  { id: 'pour', name: 'Pour' },
  { id: 'flame', name: 'Flame' },
  { id: 'timing', name: 'Timing' },
  { id: 'peel', name: 'Peel' },
];
export const allGold = (won) => MEDALS.every(({ id }) => won[id]?.grade === 'gold');

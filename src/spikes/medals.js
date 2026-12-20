// The rules for the three medals. Everyone who finishes a step gets at least
// bronze, and the "for me" buttons can earn silver, so nobody is shut out.

import { GOALS } from './guide.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Kept the boil gentle: how many times did the pot spit? */
export function flameMedal({ spills, helped }) {
  const grade = helped ? 'silver' : spills === 0 ? 'gold' : spills <= 3 ? 'silver' : 'bronze';
  return { grade, note: helped ? 'With help' : spills ? plural(spills, 'spill') : 'No spills' };
}

// The ring and the medal must agree even when the displayed degrees round up.
export function timingZone({ band, near }, middle) {
  const inside = ([low, high]) => middle >= low && middle <= high;
  return inside(band) ? 'gold' : inside(near) ? 'silver' : 'out';
}

export function timingMedal({ goal, right, liftF }) {
  const zone = timingZone(GOALS[goal], liftF);
  const grade = right && zone !== 'out' ? zone : 'bronze';
  return { grade, note: `Out at ${Math.round(liftF)}°F` };
}

/** Peeled it in as few swipes as possible. */
export function peelMedal({ swipes, helped }) {
  const grade = helped ? 'silver' : swipes <= 3 ? 'gold' : swipes <= 6 ? 'silver' : 'bronze';
  return { grade, note: helped ? 'With help' : plural(swipes, 'swipe') };
}

export const MEDALS = [
  { id: 'flame', name: 'Flame' },
  { id: 'timing', name: 'Timing' },
  { id: 'peel', name: 'Peel' },
];
export const allGold = (won) => MEDALS.every(({ id }) => won[id]?.grade === 'gold');

// The rules for the three medals. Everyone who finishes a step gets at least
// bronze, and the "for me" buttons can earn silver, so nobody is shut out.

import { GOALS } from './guide.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Kept the boil gentle: how many times did the pot spit? */
export function flameMedal({ spills, helped }) {
  const grade = helped ? 'silver' : spills === 0 ? 'gold' : spills <= 3 ? 'silver' : 'bronze';
  return { grade, note: helped ? 'With help' : spills ? plural(spills, 'spill') : 'No spills' };
}

/** Pulled the egg out at the right moment. Gold is green on the ring, silver is orange. */
export function timingMedal({ goal, right, liftF }) {
  const mid = Math.round(liftF);
  const inside = ([low, high]) => mid >= low && mid <= high;
  const { band, near } = GOALS[goal];
  const grade = right && inside(band) ? 'gold' : right && inside(near) ? 'silver' : 'bronze';
  return { grade, note: `Out at ${mid}°F` };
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

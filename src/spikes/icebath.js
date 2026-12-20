// The ice bath as a timing game. In ice the shell cools at once, but heat stored
// inside keeps flowing into the middle, so the middle keeps warming for a couple
// of minutes, peaks and only then cools. Gold is taking the egg out just after
// that peak: the middle has stopped warming, so the cooking has stopped.

import { createEgg, heat, ICE_F } from '../data/eggheat.js';

const ROOM_F = 70;
const STEP = 0.5; // model seconds per step when looking ahead

const copy = (egg) => {
  const c = createEgg('large');
  c.radius = egg.radius;
  c.T.set(egg.T);
  c.max.set(egg.max);
  c.hot = egg.hot;
  return c;
};

/** Look ahead with a copy of the egg: when does the middle stop warming? Times are model seconds in the ice. */
export function iceTarget(egg) {
  const c = copy(egg);
  let peak = c.T[0];
  let at = 0;
  for (let t = STEP; t <= 600; t += STEP) {
    heat(c, STEP, ICE_F);
    if (c.T[0] > peak) {
      peak = c.T[0];
      at = t;
    } else if (c.T[0] < peak - 0.5) break;
  }
  return { peakAt: at, band: [at, at + 15], near: [at - 20, at + 45], end: at + 120 };
}

export function iceZone({ band, near }, t) {
  const inside = ([low, high]) => t >= low && t <= high;
  return inside(band) ? 'gold' : inside(near) ? 'silver' : 'out';
}

/** Model seconds per real second: quick at first, then steady while the gold part comes up. */
export function iceRate(t, { peakAt }) {
  return t < peakAt - 45 ? 80 : 50;
}

/**
 * Once it's out of the ice, any heat still inside finishes moving at room
 * temperature. Record the hottest each layer gets, without changing what the egg
 * shows now, so the yolk is judged on everything that happened to it.
 */
export function settle(egg) {
  const c = copy(egg);
  heat(c, 900, ROOM_F);
  egg.max.set(c.max);
  egg.hot = c.hot;
  return egg;
}

/** For tests and for starting at a later step: an ideal bath, out at the start of gold, then settled. */
export function bathe(egg) {
  const { band } = iceTarget(egg);
  heat(egg, band[0] + 5, ICE_F);
  return settle(egg);
}

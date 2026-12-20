// One complete stir advances the bath just beyond the middle's temperature
// peak. The duration is independent of how fast a player can move their hand.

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
  return { peakAt: at, finish: at + 5 };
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

// Start a later step with the same completed bath as the interactive cook.
export function bathe(egg) {
  heat(egg, iceTarget(egg).finish, ICE_F);
  return settle(egg);
}

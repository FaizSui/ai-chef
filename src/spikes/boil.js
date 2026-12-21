// How the pot answers the burner, and the "keep it gentle" game.
//
// Two true things make it a game. Bubbles lag behind the knob, so you have to
// act early. And a pot that has been on the fire a while needs less flame to keep
// boiling, so the right setting keeps creeping down.

export const GENTLE = [0.38, 0.72]; // how hard it bubbles, 0 to 1
const WILD = 0.84; // past this, water jumps out of the pot
const HOLD = 2.8; // seconds of gentle bubbles to win
export const SOAKED = 1.35;

const smooth = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const toward = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));

export const freshBoil = () => ({ helped: false, soak: 0.8, boiled: false, hold: 0, spills: 0, spillIn: 0.25, time: 0, wild: 0, slips: 0, fromHigh: false, settled: false });

export function mood(g) {
  // once it has boiled, cooler water just means: turn it back up
  if (g.waterF < 205) return g.pot.boiled ? 'calm' : 'heating';
  const v = g.boil.current;
  return v > GENTLE[1] ? 'wild' : v < GENTLE[0] ? 'calm' : 'gentle';
}

// The hottest the water can get at this setting.
const holdsAt = (g, heat) => (heat < 0.06 ? 75 : Math.min(212, 145 + heat * 160 * Math.max(1, g.pot.soak)));
/** Warm, but this flame will never bring it to a boil. */
export const tooLow = (g) => holdsAt(g, g.heat) < 211 && g.waterF > holdsAt(g, g.heat) - 25;

/** Advance the water by dt seconds. `heat` is the knob, 0 to 1. */
export function stepBoil(g, heat, dt) {
  const b = g.pot;
  const playing = g.step === 'boil' && !g.moving;
  const holds = holdsAt(g, heat);
  const up = 2.5 + 30 * heat ** 1.35; // degrees a second: High is about twice as fast as Boil
  g.waterF += Math.max((g.step === 'boil' ? -3 : -13) * dt, // a full pot cools slowly
    Math.min(up * dt, holds - g.waterF));

  if (g.waterF > 208) b.boiled = true;
  if (playing && g.waterF > 205) b.soak = toward(b.soak, SOAKED, 0.32 * Math.min(1, heat * 1.6), dt);
  const target = Math.min(1.08, heat * b.soak) * smooth(g.waterF, 160, 210);
  g.boil.current = toward(g.boil.current, target, target > g.boil.current ? 3 : 3.4, dt);

  // The science part of the step isn't scored; the gentle boil after it is.
  if (!playing || b.hold >= 1 || (g.lab && g.lab !== 'gentle')) return;
  if (b.fromHigh) {
    // coming down from High: nothing counts until it first gets gentle, and then
    // every time it leaves gentle again is a slip
    const gentle = mood(g) === 'gentle';
    if (!b.settled && !gentle) return;
    if (b.settled && b.wasGentle && !gentle) b.slips += 1;
    b.settled = true;
    b.wasGentle = gentle;
  }
  // quiet help: the longer you've been trying, the faster the gentle moments count
  if (b.boiled) b.time += dt;
  if (b.boiled && g.boil.current > GENTLE[1]) b.wild += dt; // for the medal: gold never gets here
  if (mood(g) === 'gentle') b.hold = Math.min(1, b.hold + ((1 + Math.max(0, b.time - 5) * 0.25) * dt) / HOLD);
  if (g.boil.current > WILD && g.waterF > 205) {
    b.spillIn -= dt;
    if (b.spillIn <= 0) {
      b.spillIn = 0.42;
      b.spills += 1;
      b.hold = Math.max(0, b.hold - 0.04);
      g.spill?.();
    }
  } else b.spillIn = 0.25;
}

/** Where a steady hand would put the knob right now, for "Boil it for me". */
export const steady = (g) => (g.waterF < 203 ? 1 : Math.min(1, 0.56 / g.pot.soak));

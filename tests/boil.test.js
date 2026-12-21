import test from 'node:test';
import assert from 'node:assert/strict';
import { freshBoil, mood, steady, stepBoil } from '../src/spikes/boil.js';

// Plays the boiling step with a given hand on the knob. `think(game, t, knob)` returns the knob.
function play(think, { fps = 60, limit = 40, start = 1 } = {}) {
  const g = { step: 'boil', moving: false, waterF: 75, boil: { current: 0 }, pot: freshBoil(), spill() {} };
  let knob = start;
  let t = 0;
  while (g.pot.hold < 1 && t < limit) {
    knob = Math.max(0, Math.min(1, think(g, t, knob)));
    stepBoil(g, knob, 1 / fps);
    t += 1 / fps;
  }
  return { t, won: g.pot.hold >= 1, spills: g.pot.spills, waterF: g.waterF, knob };
}

// A person: notices a change late, then turns the knob at a human speed.
function person(delay, speed = 0.9) {
  const seen = [];
  return (g, t, knob) => {
    seen.push([t, mood(g)]);
    const then = seen.findLast(([s]) => s <= t - delay)?.[1] ?? 'heating';
    if (then === 'wild') return knob - speed / 60;
    if (then === 'calm') return knob + (speed * 0.5) / 60;
    return knob;
  };
}

test('the helper button wins without spilling, at any frame rate', () => {
  for (const fps of [30, 60, 120]) {
    const r = play((g) => steady(g), { fps });
    assert.ok(r.won && r.spills === 0 && r.t < 12, JSON.stringify(r));
  }
});

test('people with quick and slow reactions all win in reasonable time', () => {
  for (const delay of [0.2, 0.5, 0.9]) {
    for (const speed of [0.3, 0.6, 1]) {
      const r = play(person(delay, speed));
      assert.ok(r.won && r.t < 20, `${delay}s late, speed ${speed}: ${JSON.stringify(r)}`);
    }
  }
});

test('turning it off by mistake can always be recovered', () => {
  const careful = person(0.4);
  const r = play((g, t, knob) => (t > 6 && t < 9 ? 0 : careful(g, t, knob)), { limit: 60 });
  assert.ok(r.won && r.t < 30, JSON.stringify(r));
});

test('High heats much faster than Boil, and Low never gets there', () => {
  const time = (knob) => {
    let reached = null;
    play((g, t) => {
      if (reached === null && g.waterF >= 211) reached = t;
      return knob;
    }, { limit: 25 });
    return reached;
  };
  const high = time(1);
  const boil = time(0.6);
  if (process.env.SHOW) console.log('seconds to boil: High', high?.toFixed(1), ' Boil', boil?.toFixed(1), ' Low', time(0.3));
  assert.ok(high < 5 && boil > high * 1.6 && boil < 9.5, `${high} ${boil}`);
  assert.equal(time(0.3), null);
});

test('leaving it on High never wins and keeps spitting', () => {
  const r = play(() => 1, { limit: 20 });
  assert.ok(!r.won && r.spills > 10, JSON.stringify(r));
});

test('a knob left alone goes from gentle to wild as the pot soaks up heat', () => {
  const r = play((g) => (g.waterF < 203 ? 1 : 0.62), { limit: 20 });
  const moods = [];
  play((g) => {
    g.pot.hold = 0; // keep going past the win
    if (g.pot.boiled) moods.push(mood(g));
    return g.waterF < 203 ? 1 : 0.62;
  }, { limit: 25 });
  assert.ok(moods.includes('gentle'));
  assert.equal(moods.at(-1), 'wild');
  if (process.env.SHOW) {
    console.log('0.62 left alone', JSON.stringify(r));
    for (const d of [0.2, 0.5, 0.9]) for (const v of [0.3, 0.6, 1]) console.log(d, v, JSON.stringify(play(person(d, v))));
  }
});

test('the water never passes 212°F', () => {
  assert.ok(play(() => 1, { limit: 20 }).waterF <= 212);
});

test('flame gold takes turning down before it boils; waiting to see wild bubbles is silver', async () => {
  const { flameMedal } = await import('../src/spikes/medals.js');
  const medal = (think) => {
    const g = { step: 'boil', moving: false, waterF: 75, boil: { current: 0 }, pot: freshBoil(), spill() {} };
    let knob = 1;
    for (let t = 0; g.pot.hold < 1 && t < 40; t += 1 / 60) {
      knob = Math.max(0, Math.min(1, think(g, t, knob)));
      stepBoil(g, knob, 1 / 60);
    }
    return flameMedal(g.pot).grade;
  };
  assert.equal(medal((g, t, knob) => (g.waterF < 196 ? 1 : knob === 1 ? 0.45 : knob)), 'gold');
  for (const delay of [0.2, 0.5]) assert.notEqual(medal(person(delay, 1)), 'gold', `reacting ${delay}s late`);
  assert.equal(medal((g) => steady(g)), 'gold');
});

test('coming down from High: nothing counts until it is gentle, then every slip does', async () => {
  const { flameMedal } = await import('../src/spikes/medals.js');
  const down = (think) => {
    const g = { step: 'boil', moving: false, lab: 'gentle', waterF: 212, boil: { current: 1.05 }, pot: { ...freshBoil(), soak: 1.3, boiled: true, fromHigh: true }, spill() {} };
    let t = 0;
    for (; g.pot.hold < 1 && t < 30; t += 1 / 60) stepBoil(g, think(t), 1 / 60);
    return { ...g.pot, t, medal: flameMedal(g.pot).grade };
  };
  const steadyHand = down((t) => (t < 1 ? 1 : 0.42));
  assert.equal(steadyHand.medal, 'gold');
  assert.equal(steadyHand.spills, 0);
  const tooFar = down((t) => (t < 1.4 ? 0.1 : 0.45));
  assert.ok(tooFar.slips > 0 && tooFar.hold >= 1, JSON.stringify(tooFar));
  assert.equal(tooFar.medal, 'silver');
});

test('the science part is never graded', () => {
  const g = { step: 'boil', moving: false, lab: 'high', waterF: 212, boil: { current: 1 }, pot: { ...freshBoil(), boiled: true }, spill() {} };
  for (let t = 0; t < 8; t += 1 / 60) stepBoil(g, 1, 1 / 60);
  assert.deepEqual([g.pot.spills, g.pot.wild, g.pot.hold], [0, 0, 0]);
});

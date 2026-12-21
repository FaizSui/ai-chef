import test from 'node:test';
import assert from 'node:assert/strict';
import { createWater, DEPTH, freedAt, speedAt, stepWater, TOP } from '../src/spikes/molecules.js';

function run(tempF, flame, seconds, w = createWater()) {
  let speed = 0;
  let n = 0;
  const before = w.freed;
  for (let t = 0; t < seconds; t += 1 / 60) {
    stepWater(w, { tempF, flame }, 1 / 60);
    if (t > 1) for (const m of w.molecules) if (!m.bubble && !m.air) (speed += m.vx ** 2 + m.vy ** 2), n++;
  }
  return { w, speed: Math.sqrt(speed / n), freed: w.freed - before };
}

test('below boiling, heating speeds molecules up and frees none', () => {
  const cold = run(75, 1, 4);
  const hot = run(200, 1, 4);
  assert.ok(hot.speed > cold.speed * 1.8, `${cold.speed} ${hot.speed}`);
  assert.equal(cold.freed + hot.freed, 0);
});

test('while boiling, a bigger flame frees more molecules and makes none of them faster', () => {
  const gentle = run(212, 0.45, 8);
  const high = run(212, 1, 8);
  assert.ok(high.freed > gentle.freed * 2.5, `${gentle.freed} ${high.freed}`);
  assert.ok(Math.abs(high.speed / gentle.speed - 1) < 0.06, `${gentle.speed} ${high.speed}`);
  assert.equal(speedAt(212), speedAt(300));
  assert.equal(freedAt(211, 1), 0);
});

test('molecules are never made, lost or thrown through the pot', () => {
  const { w } = run(212, 1, 20);
  assert.equal(w.molecules.length, createWater().molecules.length);
  for (const m of w.molecules) assert.ok(Number.isFinite(m.x + m.y + m.a) && Math.abs(m.x) < 2.5 && m.y > TOP - 0.1 && m.y < DEPTH + 0.05, JSON.stringify([m.x, m.y]));
  assert.ok(w.bubbles.length < 6);
});

test('liquid stays packed and gas stays inside its bubble', () => {
  const { w } = run(212, 1, 6);
  for (const m of w.molecules) if (m.bubble) assert.ok(Math.hypot(m.x - m.bubble.x, m.y - m.bubble.y) < m.bubble.r + 0.08);
});

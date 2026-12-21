import test from 'node:test';
import assert from 'node:assert/strict';
import { CAPACITY, pourMedal, stir } from '../src/spikes/cooking.js';

test('the pour is judged by how far from the line you stopped, either way', () => {
  assert.equal(pourMedal(1, true).grade, 'silver');
  assert.deepEqual([0.9, 0.95, 0.98, 1, 1.02, 1.05, 1.1, CAPACITY].map((v) => pourMedal(v).grade),
    ['bronze', 'silver', 'gold', 'gold', 'gold', 'silver', 'bronze', 'bronze']);
  assert.match(pourMedal(0.95).note, /5% under/);
  assert.match(pourMedal(1.1).note, /10% over/);
});

test('stir crosses the angle wrap both ways, can resume and stops at one and a half turns', () => {
  for (const sign of [-1, 1]) {
    const ice = { turn: 0 };
    for (let i = 0; i <= 40; i++) {
      const a = sign * i * Math.PI / 12;
      stir(ice, Math.cos(a), Math.sin(a));
      if (i === 18) {
        assert.ok(Math.abs(ice.progress - 0.5) < 1e-8);
        ice.last = null;
        stir(ice, Math.cos(a), Math.sin(a));
      }
    }
    assert.equal(ice.progress, 1);
  }
});

test('tapping, crossing the center and short backtracking strokes do not fake a lap', () => {
  const ice = { turn: 0 };
  for (let i = 0; i < 20; i++) {
    stir(ice, 0, 0);
    stir(ice, 0.4, 0);
    stir(ice, 0.3, 0.2);
    stir(ice, 0.4, 0);
    stir(ice, -0.4, 0);
  }
  assert.equal(ice.progress, 0);
});

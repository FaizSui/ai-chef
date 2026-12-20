import test from 'node:test';
import assert from 'node:assert/strict';
import { lipHeight, MID, pourTilt, waterLevel } from '../src/spikes/jugwater.js';

test('standing upright, the level drops evenly and ends empty', () => {
  assert.ok(Math.abs(waterLevel(1, 0) - (0.95 - MID)) < 0.01);
  assert.ok(Math.abs(waterLevel(0.5, 0) - (0.5175 - MID)) < 0.01);
  assert.equal(waterLevel(0, 0), null);
  assert.equal(waterLevel(0, 1.5), null);
});

test('an emptier jug has to tip further before it pours', () => {
  let last = 0;
  for (let left = 1; left >= 0; left -= 0.05) {
    const tilt = pourTilt(left);
    assert.ok(tilt >= last - 1e-6, `${left}: ${tilt} after ${last}`);
    last = tilt;
  }
  assert.ok(pourTilt(1) > 0.05 && pourTilt(1) < 0.8, `${pourTilt(1)}`);
  assert.ok(last > 1.1 && last < 1.9, `${last}`);
});

test('at the pouring tilt the water is right at the lip', () => {
  for (const left of [0.9, 0.6, 0.3, 0.1]) {
    const tilt = pourTilt(left);
    assert.ok(Math.abs(waterLevel(left, tilt) - lipHeight(tilt)) < 0.04, `${left}`);
  }
  if (process.env.SHOW) console.log([1, 0.75, 0.5, 0.25, 0.1, 0].map((l) => [l, pourTilt(l).toFixed(2)].join(': ')).join('  '));
});

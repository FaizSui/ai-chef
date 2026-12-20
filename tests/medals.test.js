import test from 'node:test';
import assert from 'node:assert/strict';
import { BOIL_F, createEgg, heat, ICE_F, ICE_SECONDS, judge } from '../src/data/eggheat.js';
import { GOALS } from '../src/spikes/guide.js';
import { allGold, flameMedal, peelMedal, timingMedal } from '../src/spikes/medals.js';

test('flame: no spills is gold, help is silver, a mess is still bronze', () => {
  assert.equal(flameMedal({ spills: 0 }).grade, 'gold');
  assert.equal(flameMedal({ spills: 2 }).grade, 'silver');
  assert.equal(flameMedal({ spills: 12 }).grade, 'bronze');
  assert.equal(flameMedal({ spills: 0, helped: true }).grade, 'silver');
  assert.equal(flameMedal({ spills: 1 }).note, '1 spill');
});

test('peel: fewer swipes is better', () => {
  assert.deepEqual([2, 3, 4, 6, 7, 20].map((swipes) => peelMedal({ swipes }).grade), ['gold', 'gold', 'silver', 'silver', 'bronze', 'bronze']);
  assert.equal(peelMedal({ swipes: 0, helped: true }).grade, 'silver');
});

// Cook real (modeled) eggs to every temperature and check the medal never disagrees with the egg.
test('timing: gold and silver always means the egg came out right', () => {
  for (const goal of Object.keys(GOALS)) {
    const seen = new Set();
    for (let target = 70; target <= 195; target += 1) {
      const egg = createEgg('large');
      while (Math.round(egg.T[0]) < target) heat(egg, 1, BOIL_F);
      const liftF = egg.T[0];
      heat(egg, ICE_SECONDS, ICE_F);
      const right = judge(egg) === goal;
      const { grade } = timingMedal({ goal, right, liftF });
      seen.add(grade);
      if (grade !== 'bronze') assert.ok(right, `${goal} at ${target}`);
      // every degree drawn green or orange really does give the right yolk
      const { near } = GOALS[goal];
      if (target >= near[0] && target <= near[1]) assert.ok(right, `${goal}: ${target} is on the ring but wrong`);
    }
    assert.ok(seen.size === 3, goal);
  }
});

test('the title is only for three golds', () => {
  const gold = { grade: 'gold' };
  assert.ok(allGold({ flame: gold, timing: gold, peel: gold }));
  assert.ok(!allGold({ flame: gold, timing: gold }));
  assert.ok(!allGold({ flame: gold, timing: gold, peel: { grade: 'silver' } }));
});

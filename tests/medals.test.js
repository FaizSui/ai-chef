import test from 'node:test';
import assert from 'node:assert/strict';
import { BOIL_F, createEgg, heat, ICE_F, judge } from '../src/data/eggheat.js';
import { GOALS } from '../src/spikes/guide.js';
import { bathe, iceTarget, settle } from '../src/spikes/icebath.js';
const settleCopy = (egg) => settle(egg);
import { allGold, flameMedal, peelMedal, timingMedal, timingZone } from '../src/spikes/medals.js';

test('flame: no spills is gold, help is silver, a mess is still bronze', () => {
  assert.equal(flameMedal({ spills: 0 }).grade, 'gold');
  assert.equal(flameMedal({ spills: 2 }).grade, 'silver');
  assert.equal(flameMedal({ spills: 12 }).grade, 'bronze');
  assert.equal(flameMedal({ spills: 0, helped: true }).grade, 'silver');
  assert.equal(flameMedal({ spills: 1 }).note, '1 spill');
  assert.equal(flameMedal({ spills: 0, wild: 1.2 }).grade, 'silver');
  assert.equal(flameMedal({ spills: 0, wild: 0.1 }).grade, 'gold');
});

test('peel: fewer swipes is better', () => {
  assert.deepEqual([2, 3, 4, 6, 7, 20].map((swipes) => peelMedal({ swipes }).grade), ['gold', 'gold', 'silver', 'silver', 'bronze', 'bronze']);
  assert.equal(peelMedal({ swipes: 0, helped: true }).grade, 'silver');
});

// Cook real (modeled) eggs to every temperature and check the medal never disagrees with the egg.
test('timing: gold and silver always means the egg came out right', () => {
  for (const goal of Object.keys(GOALS)) {
    const seen = new Set();
    for (let target = 70; target <= 195; target += 0.5) {
      const egg = createEgg('large');
      while (egg.T[0] < target) heat(egg, 0.5, BOIL_F);
      const liftF = egg.T[0];
      bathe(egg);
      const right = judge(egg) === goal;
      const { grade } = timingMedal({ goal, right, liftF });
      seen.add(grade);
      if (grade !== 'bronze') assert.ok(right, `${goal} at ${target}`);
      // every degree drawn gold or silver really does give the right yolk
      const { near } = GOALS[goal];
      if (liftF >= near[0] && liftF <= near[1]) assert.ok(right, `${goal}: ${target} is on the ring but wrong`);
    }
    assert.ok(seen.size === 3, goal);
  }
});

test('the bar uses exact temperatures even when the number rounds into gold', () => {
  for (const goal of Object.values(GOALS)) {
    const [start, end] = goal.band;
    assert.equal(timingZone(goal, start), 'gold');
    assert.equal(timingZone(goal, end), 'gold');
    assert.equal(timingZone(goal, start - 0.01), 'silver');
    assert.equal(timingZone(goal, end + 0.01), 'silver');
    assert.equal(timingZone(goal, goal.near[1] + 0.01), 'out');
  }
});

test('the title is only for four golds', () => {
  const gold = { grade: 'gold' };
  assert.ok(allGold({ pour: gold, flame: gold, timing: gold, peel: gold }));
  assert.ok(!allGold({ pour: gold, flame: gold, timing: gold }));
  assert.ok(!allGold({ pour: gold, flame: gold, timing: gold, peel: { grade: 'silver' } }));
});

test('only the lift is timed', () => {
  const liftF = GOALS.jammy.band[0];
  assert.equal(timingMedal({ goal: 'jammy', right: true, liftF }).grade, 'gold');
  assert.equal(timingMedal({ goal: 'jammy', right: false, liftF }).grade, 'bronze');
});

test('a full stir cools the middle just past its temperature peak', () => {
  for (const [id, goal] of Object.entries(GOALS)) {
    const egg = createEgg('large');
    while (egg.T[0] < goal.band[0]) heat(egg, 0.1, BOIL_F);
    const target = iceTarget(egg);
    assert.ok(target.peakAt > 90);
    heat(egg, target.peakAt, ICE_F);
    const peak = egg.T[0];
    heat(egg, target.finish - target.peakAt, ICE_F);
    assert.ok(egg.T[0] < peak);
    assert.equal(judge(settle(egg)), id);
  }
});

test('ice: taking it out early or late never changes the yolk', () => {
  for (const [id, goal] of Object.entries(GOALS)) {
    for (const lift of [goal.near[0], goal.band[0], goal.near[1]]) {
      for (const out of [5, 60, 'end']) {
        const egg = createEgg('large');
        while (egg.T[0] < lift) heat(egg, 0.1, BOIL_F);
        heat(egg, out === 'end' ? iceTarget(egg).peakAt + 120 : out, ICE_F);
        assert.equal(judge(settleCopy(egg)), id, `${goal.name}, lift ${lift}, out at ${out}`);
      }
    }
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { BOIL_F, createEgg, heat, ICE_F, judge } from '../src/data/eggheat.js';
import { GOALS } from '../src/spikes/guide.js';
import { bathe, iceRate, iceTarget, iceZone, settle } from '../src/spikes/icebath.js';
const settleCopy = (egg) => settle(egg);
import { allGold, flameMedal, sliceMedal, timingMedal, timingZone } from '../src/spikes/medals.js';

test('flame: no spills is gold, help is silver, a mess is still bronze', () => {
  assert.equal(flameMedal({ spills: 0 }).grade, 'gold');
  assert.equal(flameMedal({ spills: 2 }).grade, 'silver');
  assert.equal(flameMedal({ spills: 12 }).grade, 'bronze');
  assert.equal(flameMedal({ spills: 0, helped: true }).grade, 'silver');
  assert.equal(flameMedal({ spills: 1 }).note, '1 spill');
  assert.equal(flameMedal({ spills: 0, wild: 1.2 }).grade, 'silver');
  assert.equal(flameMedal({ spills: 0, wild: 0.1 }).grade, 'gold');
});

test('slice: straight and centered is gold, a wandering knife or an off-center start is not', () => {
  assert.equal(sliceMedal({ wobble: 0.01, offset: 0.01 }).grade, 'gold');
  assert.equal(sliceMedal({ wobble: 0.05, offset: 0 }).grade, 'silver');
  assert.equal(sliceMedal({ wobble: 0.01, offset: 0.05 }).grade, 'silver');
  assert.equal(sliceMedal({ wobble: 0.12, offset: 0 }).grade, 'bronze');
  assert.equal(sliceMedal({ wobble: 0, offset: 0.09 }).grade, 'bronze');
  assert.equal(sliceMedal({ helped: true }).grade, 'silver');
  assert.equal(sliceMedal({ wobble: 0.1 }).note, 'Crooked cut');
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
  assert.ok(allGold({ pour: gold, flame: gold, timing: gold, slice: gold }));
  assert.ok(!allGold({ pour: gold, flame: gold, timing: gold }));
  assert.ok(!allGold({ pour: gold, flame: gold, timing: gold, slice: { grade: 'silver' } }));
});

test('timing: the medal is the weaker of the pot and the ice', () => {
  const liftF = (GOALS.jammy.band[0] + GOALS.jammy.band[1]) / 2;
  assert.equal(timingMedal({ goal: 'jammy', right: true, liftF, ice: 'gold' }).grade, 'gold');
  assert.equal(timingMedal({ goal: 'jammy', right: true, liftF, ice: 'silver' }).grade, 'silver');
  assert.equal(timingMedal({ goal: 'jammy', right: true, liftF, ice: 'out' }).grade, 'bronze');
  assert.equal(timingMedal({ goal: 'jammy', right: false, liftF, ice: 'gold' }).grade, 'bronze');
});

test('ice: stirring stops short of the peak, then gold starts when the middle stops warming', () => {
  for (const goal of Object.values(GOALS)) {
    const egg = createEgg('large');
    while (egg.T[0] < goal.band[0]) heat(egg, 0.1, BOIL_F);
    const target = iceTarget(egg);
    assert.ok(target.peakAt > 90 && target.stirred < target.near[0], goal.name);
    heat(egg, target.stirred, ICE_F); // the stir
    let t = target.stirred;
    let last = egg.T[0];
    let gold = 0;
    let warning = 0;
    const fps = 60;
    while (t < target.end) {
      const step = iceRate(t, target) / fps;
      heat(egg, step, ICE_F);
      t += step;
      const zone = iceZone(target, t);
      if (zone === 'gold') gold += 1 / fps;
      else if (t < target.band[0]) warning += 1 / fps;
      if (t < target.peakAt - 1) assert.ok(egg.T[0] >= last - 1e-9, `${goal.name}: cooled before the peak`);
      if (zone === 'gold' && t > target.peakAt + 2) assert.ok(egg.T[0] < last, `${goal.name}: gold but still warming`);
      last = egg.T[0];
    }
    assert.ok(gold > 0.22 && gold < 0.4, `${goal.name}: ${gold}s`);
    assert.ok(warning > 1.2, `${goal.name}: only ${warning}s to get ready`);
  }
});

test('ice: taking it out early or late never changes the yolk', () => {
  for (const [id, goal] of Object.entries(GOALS)) {
    for (const lift of [goal.near[0], goal.band[0], goal.near[1]]) {
      for (const out of [5, 60, 'end']) {
        const egg = createEgg('large');
        while (egg.T[0] < lift) heat(egg, 0.1, BOIL_F);
        heat(egg, out === 'end' ? iceTarget(egg).end : out, ICE_F);
        assert.equal(judge(settleCopy(egg)), id, `${goal.name}, lift ${lift}, out at ${out}`);
      }
    }
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createEgg, heat, judge, ringCount, YOLK_FRACTION, BOIL_F, ICE_F, ICE_SECONDS, LAB_SPEED } from '../src/data/eggheat.js';
import { STEPS, GOALS, judgeFor } from '../src/spikes/guide.js';

const watch = STEPS.find((s) => s.id === 'watch');
const lift = STEPS.find((s) => s.id === 'lift');
const white = Math.round(YOLK_FRACTION * ringCount) + 1;

function cook(goal, target, fps = 60) {
  const egg = createEgg('large');
  const e = { egg, white: egg.T[white] };
  const game = { eggs: [e], focus: 0, waterF: BOIL_F, heatPointer: null };
  assert.equal(watch.rate(game), 0);
  game.heatPointer = 0;
  let frames = 0;
  const advance = (step) => {
    assert.ok(++frames < fps * 60, 'guide stalled');
    heat(egg, step.rate(game, goal) * LAB_SPEED / fps, BOIL_F);
    e.white = egg.T[white];
  };
  while (!watch.done(game)) advance(watch);
  assert.ok(e.white > egg.T[0]);
  while (Math.round(egg.T[0]) < target) advance(lift);
  const atLift = egg.T[0];
  for (let i = 0; i < fps * 4; i++) heat(egg, ICE_SECONDS / (fps * 4), ICE_F);
  assert.ok(egg.max[0] > atLift);
  return judge(egg);
}

for (const [goal, { name, band }] of Object.entries(GOALS)) {
  test(name + ' survives carryover throughout the aiming band', () => {
    for (const fps of [30, 60, 120]) {
      for (const target of band) assert.equal(cook(goal, target, fps), goal);
    }
  });
}

test('a late soft egg and an early hard egg get different retry advice', () => {
  const late = judgeFor('jammy', cook('jammy', 135));
  const early = judgeFor('hard', cook('hard', 110));
  assert.equal(late.title, 'Too long');
  assert.equal(early.title, 'Too soon');
  assert.match(late.retry, /white sets/);
  assert.match(early.retry, /160°F/);
  assert.equal(judgeFor('hard', 'hard').retry, '');
});

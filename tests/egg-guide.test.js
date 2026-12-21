import test from 'node:test';
import assert from 'node:assert/strict';
import { createEgg, heat, judge, ringCount, YOLK_FRACTION, BOIL_F, ICE_F, ICE_SECONDS, LAB_SPEED } from '../src/data/eggheat.js';
import { STEPS, GOALS, judgeFor, story } from '../src/spikes/guide.js';
import { bathe } from '../src/spikes/icebath.js';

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
  bathe(egg);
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

test('the gold window is tiny but fair, and a little late still gives the right yolk', () => {
  for (const [goal, { band }] of Object.entries(GOALS)) {
    const egg = createEgg('large');
    while (egg.T[white] < 160) heat(egg, 1, BOIL_F);
    const game = { eggs: [{ egg }], focus: 0, waterF: BOIL_F };
    let t = 0;
    let warning = null;
    let gold = 0;
    while (egg.T[0] <= band[1]) {
      if (egg.T[0] >= band[0]) {
        warning ??= t;
        gold += 1 / 60;
      }
      heat(egg, (lift.rate(game, goal) * LAB_SPEED) / 60, BOIL_F);
      t += 1 / 60;
    }
    if (process.env.SHOW) console.log(goal, 'appears after', warning.toFixed(1), 's, gold for', gold.toFixed(2), 's');
    assert.ok(warning > 2, `${goal}: only ${warning}s to get ready`);
    // orders that hide the gold zone get a wider one
    const [least, most] = GOALS[goal].needs ? [0.55, 0.95] : [0.24, 0.36];
    assert.ok(gold > least && gold < most, `${goal}: ${gold}s`);
    // half a second past gold
    for (let i = 0; i < 30; i++) heat(egg, (lift.rate(game, goal) * LAB_SPEED) / 60, BOIL_F);
    bathe(egg);
    assert.equal(judge(egg), goal);
  }
});

test('a late soft egg and an early hard egg get different retry advice', () => {
  const late = judgeFor('jammy', cook('jammy', 135));
  const early = judgeFor('hard', cook('hard', 110));
  assert.equal(late.title, 'Too long');
  assert.equal(early.title, 'Too soon');
  assert.match(late.retry, /113 to 115°F/);
  assert.match(early.retry, /139 to 143°F/);
  assert.equal(judgeFor('hard', 'hard').retry, '');
});

// What an egg becomes, and what it would be if it stopped cooking on leaving the pot.
function outcome(target) {
  const egg = createEgg('large');
  while (egg.T[0] < target) heat(egg, 0.1, BOIL_F);
  const stopped = judge(egg);
  const liftF = egg.T[0];
  bathe(egg);
  return { stopped, result: judge(egg), liftF, peak: egg.max[0] };
}

test('waiting for 149°F on a medium egg gives a hard one, next to the medium it would have been', () => {
  const o = outcome(GOALS.fudgy.needs);
  assert.equal(o.stopped, 'fudgy');
  assert.equal(o.result, 'hard');
  const first = story({ goal: 'fudgy', ...o, misses: 1, named: false });
  assert.ok(first.compare);
  assert.match(first.say, /warmed 19°F more.*carryover cooking/);
  assert.match(first.hint, /both halves/);
  assert.doesNotMatch(story({ goal: 'fudgy', ...o, misses: 2 }).say, /carryover/);
  assert.match(story({ goal: 'fudgy', ...o, misses: 2 }).hint, /sooner/);
  assert.match(story({ goal: 'fudgy', ...o, misses: 9 }).hint, /about 127°F/);
});

test('using what medium taught earns gold on hard, and waiting for 158°F still gives a firm yolk', () => {
  const early = outcome(141);
  assert.equal(early.result, 'hard');
  assert.ok(141 >= GOALS.hard.band[0] && 141 <= GOALS.hard.band[1]);
  assert.ok(story({ goal: 'hard', ...early }).compare);
  const late = outcome(159);
  assert.equal(late.result, 'hard');
  const told = story({ goal: 'hard', ...late });
  assert.ok(!told.compare && !told.hint);
  assert.match(told.say, /already firm/);
});

test('a soft egg has nothing to compare, which is why it teaches the controls', () => {
  const o = outcome(114);
  assert.equal(o.stopped, o.result);
});

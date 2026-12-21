// The guided cook: nine steps, each with an exact instruction, the one thing
// that finishes it, the camera shot it's filmed from, and how fast egg time runs.

import { YOLK_SET_F, YOLK_THICK_F } from '../data/eggheat.js';
import { mood, tooLow } from './boil.js';

const RANK = ['runny-white', 'jammy', 'fudgy', 'hard', 'green'];
// The temperatures to aim for are lower than the ones where yolk sets, because heat
// keeps moving inward for a while after the egg leaves the pot. Checked against the model.
export const GOALS = {
  jammy: { name: 'Soft', want: 'runny yolk', yolk: '#f08a00', shine: true, band: [113.2, 114.8], near: [108, 117], speed: 0.42 },
  fudgy: { name: 'Medium', want: 'thick yolk', yolk: '#f2a52a', shine: false, band: [125, 129], near: [122, 132], speed: 0.5, needs: YOLK_THICK_F, becomes: 'Thick' },
  hard: { name: 'Hard', want: 'firm yolk', yolk: '#f3cf78', shine: false, band: [139, 143], near: [135, 148], speed: 0.7, needs: YOLK_SET_F, becomes: 'Firm' },
};
export const ORDER = ['jammy', 'fudgy', 'hard'];
// Orders with `needs` hide the gold zone. The bar only marks how hot that yolk has
// to get, so the player has to work out how much warming happens after the pot.
// Their gold bands are wider than soft's, because nothing on screen shows them.
// The timing bar: `band` earns gold, `near` earns silver. Both are inside the
// range that gives the right yolk, counting the warming that goes on in the ice. Only judge() scores the egg itself.
export function liftRate(mid, { band: [low], speed }) {
  return mid < low - 14 ? 1.3 : speed; // quick until the target comes into view, then steady, with no slowing down
}

const WHY = {
  'runny-white': 'The white stayed runny.',
  jammy: 'The white set while the middle stayed runny.',
  fudgy: 'The middle got hot enough to thicken.',
  hard: 'The middle got hot enough to turn firm.',
  green: 'Too much time in the heat made a green ring.',
};
const RETRY = Object.fromEntries(
  Object.entries(GOALS).map(([id, { name, band }]) => [id, `For ${name.toLowerCase()}, lift at ${Math.floor(band[0])} to ${Math.ceil(band[1])}°F.`])
);
export function judgeFor(goal, result) {
  const off = RANK.indexOf(result) - RANK.indexOf(goal);
  return { right: off === 0, title: off === 0 ? 'Perfect!' : off < 0 ? 'Too soon' : 'Too long', why: WHY[result], retry: off ? RETRY[goal] : '' };
}

/**
 * What the result card says when the gold zone was hidden. `stopped` is the yolk
 * this egg would have if it had stopped cooking when it left the pot. Hints come
 * one at a time, by how many times in a row the player missed the same way.
 */
export function story({ goal, result, stopped, liftF, peak, misses = 0, named = true }) {
  const g = GOALS[goal];
  const off = RANK.indexOf(result) - RANK.indexOf(goal);
  const compare = stopped !== result;
  const rise = Math.round(peak) - Math.round(liftF);
  const say = compare
    ? `The middle warmed ${rise}°F more after you took the egg out.${named ? '' : ' Cooks call this carryover cooking.'}`
    : off === 0 ? 'The yolk was already firm when you took the egg out. You could have taken it out sooner.' : WHY[result];
  const about = `For ${g.name.toLowerCase()}, take it out at about ${Math.round((g.band[0] + g.band[1]) / 2)}°F.`;
  const late = [
    compare ? 'Look at both halves. What changed after you took the egg out?' : 'The middle was already too hot when you took it out.',
    'The middle keeps warming after the egg comes out, so take it out sooner.',
    about,
  ];
  const soon = ['Leave it in a little longer next time.', `A ${g.want} has to reach ${g.needs}°F by the end.`, about];
  const ladder = off > 0 ? late : soon;
  return { compare, say, hint: off === 0 ? '' : ladder[Math.min(Math.max(misses, 1), 3) - 1] };
}

const focus = (g) => g.eggs[g.focus];
const COLD = 'Turn the knob back to Boil.';

// shot: yaw and lift are angles (radians), r is distance, at is what it looks at,
// side slides the picture sideways (share of the width) to make room for the card.
// tall replaces any of these on phones, where up slides the picture up instead.
export const STEPS = [
  { id: 'start', shot: { yaw: -0.24, lift: 0.32, r: 9.2, at: [0.15, 1.0, 0], up: 0.02, tall: { up: 0.02, r: 9.6, at: [0, 1.15, 0.6] } } },
  {
    id: 'pour', cheer: (g) => g.pourResult.note,
    say: (g) => {
      if (g.jug?.mode === 'auto') return 'Watch it rise to the line.';
      if (g.jug?.finishing) return 'Checking the line…';
      if (g.jug?.mode === 'held') return 'Fill it up to the yellow line.';
      return g.jug?.sent > 0.02 ? 'At the line? Press Done.' : 'Drag the jug over the pot to pour.';
    },
    title: 'Fill the pot',
    button: (g) => (g.jug?.sent > 0.02 || g.jug?.mode === 'held' ? 'Done pouring' : 'Pour for me'),
    press: (g) => (g.jug?.sent > 0.02 ? g.donePour() : g.pour()),
    why: 'Tilt more to pour faster. You can pour again before pressing Done.',
    shot: { yaw: 0.04, lift: 0.6, r: 7.3, up: 0.075, at: [0.6, 1.5, 0.1], tall: { r: 8.9, at: [0.4, 1.4, 0.5], up: 0.085 } }, arrow: 'jug', done: (g) => Boolean(g.pourResult),
  },
  {
    id: 'boil', title: 'Bring the water to a gentle boil',
    cheer: (g) => (g.pot.spills || g.pot.wild >= 0.25 ? 'Got it under control!' : 'You kept it gentle!'),
    say: (g) =>
      ({
        heating: g.heat >= 0.06 && tooLow(g) ? 'Too low to boil. Turn it up.' : g.waterF > 185 && g.heat > 0.7 ? 'Almost boiling. Turn it down now, before it gets wild.' : 'Bring the water to a gentle boil.',
        wild: g.pot.fromHigh && !g.pot.settled ? 'Turn it down to a gentle boil.' : 'Too wild! Turn the knob down.',
        calm: 'Too calm. Turn the knob up a little.',
        gentle: 'Gentle bubbles. Hold it there!',
      })[mood(g)],
    button: 'Boil it for me', press: (g) => { g.autoBoil = true; g.pot.helped = true; },
    why: 'A wild boil can bang the egg around and crack it.',
    shot: { yaw: -0.14, lift: 0.5, r: 7, up: 0.075, at: [0.05, 1.3, 0.35] }, big: 'water', arrow: 'knob', done: (g) => g.lab === 'gentle' && g.pot.hold >= 1,
    // straight on and close, for looking into the cut-open pot
    close: { yaw: 0, lift: 0.1, r: 4.7, at: [0, 1.28, 0], up: 0.03, tall: { r: 6.4, at: [0, 1.0, 0], up: 0.03 } },
  },
  {
    id: 'egg', cheer: (g) => focus(g)?.rough ? 'Splash! Hold longer for a softer landing.' : 'Gently in!', title: 'Lower in an egg', say: (g) => {
      const held = g.eggs.find((e) => e.state === 'held');
      return !held ? 'Drag an egg over the pot.' : held.depth >= 0.75 ? 'Release gently!' : 'Hold over the middle to lower it.';
    }, button: 'Lower for me', press: (g) => g.toss(),
    why: 'It’s straight from the fridge, so the whole egg is about 40°F.',
    shot: { yaw: -0.1, lift: 0.46, r: 8, at: [-0.5, 1.1, 0.2], tall: { r: 8, at: [0, 1.1, 0.9], up: 0.05 } }, arrow: 'egg', done: (g) => focus(g)?.state === 'water',
  },
  {
    id: 'thermal', title: 'Turn on the thermal camera', say: () => 'Press Thermal to see heat as color.',
    why: 'Inside the egg, blue is cold and gold is hot.',
    shot: { yaw: 0.2, lift: 0.34, r: 6.6, at: [0, 1.2, 0] }, spotlight: 'thermal', done: (g) => g.lookTarget === 1,
  },
  {
    id: 'watch', title: 'Heat the egg', arrow: 'tap',
    say: (g) => g.waterF < 210 ? COLD : g.autoHeat ? 'Watch the white heat up first.' : g.heatPointer !== null ? 'Let go to pause time.' : 'Hold the egg until the white sets.',
    button: 'Heat for me', press: (g) => { g.autoHeat = true; },
    cheer: 'The white is firm. The middle is still cooler.',
    why: 'Heat moves in from the shell. The middle warms up last.',
    shot: { yaw: 0.06, lift: 0.17, r: 5.7, at: [0, 1.25, 0], side: -0.04, tall: { r: 5.8, up: 0.07, at: [0, 1.15, 0] } }, big: 'clock', rate: (g) => g.waterF >= 210 && (g.autoHeat || g.heatPointer !== null) ? 1.8 : 0, done: (g) => focus(g)?.white >= 160,
  },
  {
    id: 'lift', title: 'Take it out', say: (g, goal) => (g.waterF < 210 ? COLD : GOALS[goal].needs ? `Take it out for a ${GOALS[goal].want}.` : 'Tap the egg when the marker hits gold.'), button: 'Take it out', press: (g) => g.lift(),
    why: (g) => (g.target.needs ? `A ${g.target.want} has to reach ${g.target.needs}°F in the middle.` : 'The number is how hot the middle of the egg is.'),
    shot: { yaw: -0.08, lift: 0.22, r: 6.1, at: [0.1, 1.3, 0], side: -0.04, tall: { r: 6.2, at: [0, 1.15, 0], up: 0.11 } }, big: 'clock',
    rate: (g, goal) => g.waterF < 210 ? 0 : liftRate(focus(g)?.egg.T[0] ?? 0, GOALS[goal]), done: (g) => ['toBowl', 'cooling', 'ready'].includes(focus(g)?.state),
  },
  {
    id: 'ice', title: 'Cool it in ice water',
    arrow: 'stir',
    say: (g) => (focus(g)?.ice?.progress >= 1 ? 'Now tap the egg when the marker hits gold.' : 'Stir one and a half turns.'),
    button: (g) => (focus(g)?.ice?.progress >= 1 ? 'Take it out' : 'Stir for me'),
    press: (g) => (focus(g)?.ice?.progress >= 1 ? g.iceOut() : g.stir()),
    cheer: 'Cool enough to peel!',
    why: (g) => (focus(g)?.ice?.progress >= 1 ? 'Gold is when the middle stops warming.' : 'Start on the egg. Either direction works.'),
    shot: { yaw: 0.34, lift: 0.6, r: 4.8, at: [2.6, 0.4, 0.1] }, done: (g) => focus(g)?.state === 'ready',
  },
  {
    id: 'peel', title: 'Peel the egg', cheer: 'All clean!',
    say: (g) => {
      if (g.peel?.phase !== 'crack') return 'Swipe to peel. Drag to turn the egg.';
      const left = 6 - g.peel.taps;
      if (g.peel.time - g.peel.sameAt < 1.2) return 'Already cracked there. Tap a new spot!';
      return g.peel.taps === 0 ? 'Tap all over the egg to crack it.' : left > 1 ? `Keep tapping! ${left} more.` : left === 1 ? 'One more tap!' : 'Cracked!';
    },
    button: 'Peel it for me', press: (g) => g.peelForMe(),
    why: 'Hot water set the white before it could stick to the shell.',
    shot: { yaw: 0.02, lift: 1.02, r: 2.25, at: [2.5, 0.3, 3.2], tall: { r: 2.5, up: 0.08 } }, arrow: 'tap', done: (g) => Boolean(focus(g)?.peeled),
  },
  {
    id: 'open', title: 'Slice it in half',
    say: (g) => (performance.now() - (g.shortLine ?? -9e9) < 1500 ? 'All the way down the egg!' : 'Draw a straight line down the egg.'),
    button: 'Slice for me', press: (g) => g.open(),
    why: 'The knife follows your line, so keep it straight.',
    shot: { yaw: 0.02, lift: 1.15, r: 2.8, at: [2.5, 0.32, 3.2], tall: { r: 3.2, up: 0.07 } }, arrow: 'split', done: (g) => focus(g)?.state === 'open',
  },
  { id: 'result', big: 'result', shot: { yaw: 0.02, lift: 0.92, r: 2.9, at: [2.5, 0.36, 3.12], side: 0.12, tall: { r: 3.3, up: 0.17 } } },
];
export const COUNT = STEPS.length - 2; // the start and the result aren't numbered

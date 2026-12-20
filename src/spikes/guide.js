// The guided cook: ten steps, each with an exact instruction, the one thing
// that finishes it, the camera shot it's filmed from, and how fast egg time runs.

import { mood } from './boil.js';

const RANK = ['runny-white', 'jammy', 'fudgy', 'hard', 'green'];
// The temperatures to aim for are lower than the ones where yolk sets, because heat
// keeps moving inward for a while after the egg leaves the pot. Checked against the model.
export const GOALS = {
  jammy: { name: 'Soft', want: 'runny yolk', yolk: '#f08a00', shine: true, band: [98, 124], take: 'Pull up before the middle hits 125°F.' },
  fudgy: { name: 'Medium', want: 'thick yolk', yolk: '#f2a52a', shine: false, band: [132, 137], take: 'Pull up at 132°F in the middle.' },
  hard: { name: 'Hard', want: 'firm yolk', yolk: '#f3cf78', shine: false, band: [160, 175], take: 'Pull up at 160°F in the middle.' },
};
// Aiming bands leave a cushion for carryover. Only judge() scores the egg.
export function liftRate(mid, [low, high]) {
  if (mid < low - 8) return 1.2;
  if (mid > high + 4) return 0.75;
  return high - low < 10 ? 0.14 : 0.28;
}

const WHY = {
  'runny-white': 'The white stayed runny.',
  jammy: 'The white set while the middle stayed runny.',
  fudgy: 'The middle got hot enough to thicken.',
  hard: 'The middle got hot enough to turn firm.',
  green: 'Too much time in the heat made a green ring.',
};
const RETRY = {
  jammy: 'For soft, lift as soon as the white sets.',
  fudgy: 'For medium, lift at 132°F in the middle.',
  hard: 'For hard, lift at 160°F in the middle.',
};
export function judgeFor(goal, result) {
  const off = RANK.indexOf(result) - RANK.indexOf(goal);
  return { right: off === 0, title: off === 0 ? 'Perfect!' : off < 0 ? 'Too soon' : 'Too long', why: WHY[result], retry: off ? RETRY[goal] : '' };
}

const focus = (g) => g.eggs[g.focus];
const COLD = 'Turn the knob back to Boil.';

// shot: yaw and lift are angles (radians), r is distance, at is what it looks at,
// side slides the picture sideways (share of the width) to make room for the card.
// tall replaces any of these on phones, where up slides the picture up instead.
export const STEPS = [
  { id: 'start', shot: { yaw: -0.24, lift: 0.32, r: 9.2, at: [0.15, 1.0, 0], up: 0.02, tall: { up: 0.02, r: 9.6, at: [0, 1.15, 0.6] } } },
  {
    id: 'pour', cheer: 'Right on the line!',
    say: (g) => (g.jug?.mode === 'auto' ? 'Watch it rise to the line.' : g.jug?.mode === 'held' ? 'Keep pouring, up to the line.' : g.fill > 0.02 && g.jug?.mode === 'home' ? 'Keep going. Fill it up to the line.' : 'Drag the jug over the pot to pour.'),
    title: 'Fill the pot', button: 'Pour for me', press: (g) => g.pour(),
    why: 'Water that covers the egg carries heat to every side of it.',
    shot: { yaw: 0.04, lift: 0.6, r: 7.3, up: 0.075, at: [0.6, 1.5, 0.1], tall: { r: 8.9, at: [0.4, 1.4, 0.5], up: 0.085 } }, arrow: 'jug', done: (g) => g.fill >= 1,
  },
  {
    id: 'light', cheer: 'Lit!', title: 'Light the burner', button: 'Light for me', press: (g) => g.setHeat(1), say: () => 'Turn the red knob all the way to High.',
    why: 'The flame heats the pot, and the pot heats the water.',
    shot: { yaw: 0.2, lift: 0.37, r: 5.6, at: [0, 0.95, 0.45] }, arrow: 'knob', done: (g) => g.heat >= 0.82 && !g.turning,
  },
  {
    id: 'boil', title: 'Keep it at a gentle boil',
    cheer: (g) => (g.pot.spills ? 'Got it under control!' : 'Not a drop spilled!'),
    say: (g) =>
      ({
        heating: g.heat < 0.06 ? 'The burner is off. Turn the knob to High.' : g.heat < 0.8 ? 'High heats the water fastest.' : g.waterF < 170 ? 'Almost there. Get ready to turn it down.' : 'Now! Turn it down before it boils over.',
        wild: 'Too wild! Turn the knob down.',
        calm: 'Too calm. Turn the knob up a little.',
        gentle: 'Gentle bubbles. Hold it there!',
      })[mood(g)],
    button: 'Boil it for me', press: (g) => { g.autoBoil = true; g.pot.helped = true; },
    why: 'Boiling water stays at 212°F. Wild bubbles only splash more.',
    shot: { yaw: -0.14, lift: 0.5, r: 7, up: 0.075, at: [0.05, 1.3, 0.35] }, big: 'water', done: (g) => g.pot.hold >= 1,
  },
  {
    id: 'egg', cheer: 'It’s in!', title: 'Lower in an egg', say: () => 'Drag an egg into the water.', button: 'Drop it in for me', press: (g) => g.toss(),
    why: 'It’s straight from the fridge, so the whole egg is about 40°F.',
    shot: { yaw: -0.1, lift: 0.46, r: 8, at: [-0.5, 1.1, 0.2], tall: { r: 8, at: [0, 1.1, 0.9], up: 0.05 } }, arrow: 'egg', done: (g) => focus(g)?.state === 'water',
  },
  {
    id: 'thermal', title: 'Turn on the thermal camera', say: () => 'Press Thermal to see heat as color.',
    why: 'Blue is cold. Yellow is boiling hot. Time is paused until you’re ready.',
    shot: { yaw: 0.2, lift: 0.34, r: 6.6, at: [0, 1.2, 0] }, spotlight: 'thermal', done: (g) => g.lookTarget === 1,
  },
  {
    id: 'watch', title: 'Heat the egg', arrow: 'tap',
    say: (g) => g.waterF < 210 ? COLD : g.autoHeat ? 'Watch the white heat up first.' : g.heatPointer !== null ? 'Let go to pause time.' : 'Hold the egg until the white sets.',
    button: 'Heat for me', press: (g) => { g.autoHeat = true; },
    cheer: 'Firm white, cooler middle!',
    why: 'Heat moves in from the shell. The middle warms up last.',
    shot: { yaw: 0.06, lift: 0.17, r: 5.7, at: [0, 1.25, 0], side: -0.04, tall: { r: 5.8, up: 0.07, at: [0, 1.15, 0] } }, big: 'clock', rate: (g) => g.waterF >= 210 && (g.autoHeat || g.heatPointer !== null) ? 1.8 : 0, done: (g) => focus(g)?.white >= 160,
  },
  {
    id: 'lift', title: 'Take it out', say: (g, goal) => (g.waterF < 210 ? COLD : GOALS[goal].take), button: 'Take it out', press: (g) => g.lift(),
    why: 'Heat keeps moving toward the middle after you lift.',
    shot: { yaw: -0.08, lift: 0.22, r: 6.1, at: [0.1, 1.3, 0], side: -0.04, tall: { r: 6.2, at: [0, 1.15, 0], up: 0.11 } }, big: 'clock', arrow: 'lift',
    rate: (g, goal) => g.waterF < 210 ? 0 : liftRate(focus(g)?.egg.T[0] ?? 0, GOALS[goal].band), done: (g) => ['toBowl', 'cooling', 'ready'].includes(focus(g)?.state),
  },
  {
    id: 'ice', title: 'Cool it in ice water', say: () => 'Watch the middle in the ice bath.',
    why: 'The shell cools first. Heat inside can still warm the middle.',
    shot: { yaw: 0.34, lift: 0.6, r: 4.8, at: [2.6, 0.4, 0.1] }, done: (g) => focus(g)?.state === 'ready',
  },
  {
    id: 'peel', title: 'Peel the egg', cheer: 'All clean!',
    say: (g) => (g.peel?.phase === 'crack' ? ['Tap the egg 3 times to crack it.', 'Two more taps.', 'One more tap!', 'Cracked!'][Math.min(3, g.peel.taps)] : 'Swipe to peel. Drag to turn the egg.'),
    button: 'Peel it for me', press: (g) => g.peelForMe(),
    why: 'Hot water set the white before it could stick to the shell.',
    shot: { yaw: 0.02, lift: 1.02, r: 2.25, at: [2.5, 0.3, 3.2], tall: { r: 2.5, up: 0.08 } }, arrow: 'tap', done: (g) => Boolean(focus(g)?.peeled),
  },
  {
    id: 'open', title: 'Open it up', say: () => 'Slide the egg halves apart.', button: 'Open it for me', press: (g) => g.open(),
    why: 'Once egg turns firm, cooling it can’t turn it back.',
    shot: { yaw: 0.02, lift: 1.15, r: 2.8, at: [2.5, 0.32, 3.2], tall: { r: 3.2, up: 0.07 } }, arrow: 'split', done: (g) => focus(g)?.state === 'open',
  },
  { id: 'result', big: 'result', shot: { yaw: 0.02, lift: 0.92, r: 2.9, at: [2.5, 0.36, 3.12], side: 0.12, tall: { r: 3.3, up: 0.17 } } },
];
export const COUNT = STEPS.length - 2; // the start and the result aren't numbered

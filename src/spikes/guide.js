// The guided cook: eight steps, each with an exact instruction, the one thing
// that finishes it, the camera shot it's filmed from, and how fast egg time runs.

const RANK = ['runny-white', 'jammy', 'fudgy', 'hard', 'green'];
// The temperatures to aim for are lower than the ones where yolk sets, because heat
// keeps moving inward for a while after the egg leaves the pot. Checked against the model.
export const GOALS = {
  jammy: { name: 'Soft', want: 'runny yolk', yolk: '#f08a00', shine: true, rate: () => 0.2, take: 'Take it out now, while the middle is still under 125°F.' },
  fudgy: { name: 'Medium', want: 'thick yolk', yolk: '#f2a52a', shine: false, rate: (mid) => (mid > 117 ? 0.15 : 0.7), take: 'Take it out when the middle of the yolk reaches 132°F.' },
  hard: { name: 'Hard', want: 'firm yolk', yolk: '#f3cf78', shine: false, rate: (mid) => (mid > 150 ? 0.25 : 0.9), take: 'Take it out when the middle of the yolk reaches 160°F.' },
};
const WHY = {
  'runny-white': 'The white next to the yolk never got hot enough to turn firm.',
  jammy: 'The white turned firm, but the heat hadn’t reached the middle of the yolk yet.',
  fudgy: 'The middle got hot enough to thicken, but not to turn firm.',
  hard: 'The heat made it all the way to the middle, so the whole yolk is firm.',
  green: 'It stayed very hot for too long. Iron from the yolk and sulfur from the white made a green ring. It’s safe to eat.',
};
export function judgeFor(goal, result) {
  const off = RANK.indexOf(result) - RANK.indexOf(goal);
  return { right: off === 0, title: off === 0 ? 'Perfect!' : off < 0 ? 'Too soon' : 'Too long', why: WHY[result] };
}

const focus = (g) => g.eggs[g.focus];
const COLD = 'The water is cooling off. Turn the knob back up to Boil.';

// shot: yaw and lift are angles (radians), r is distance, at is what it looks at,
// side slides the picture sideways (share of the width) to make room for the card.
// tall replaces any of these on phones, where up slides the picture up instead.
export const STEPS = [
  { id: 'start', shot: { yaw: -0.42, lift: 0.36, r: 8.2, at: [0, 0.95, 0], side: 0, tall: { up: 0.07, r: 8.4, at: [0.1, 0.8, 0.3] } } },
  {
    id: 'light', title: 'Light the burner', say: () => 'Turn the knob to the right until it says Boil.',
    why: 'The flame heats the pot, and the pot heats the water.',
    shot: { yaw: 0.5, lift: 0.13, r: 4.3, at: [0.1, 0.5, 0], side: 0.1, tall: { yaw: -1.25, r: 5.2 } }, spotlight: 'knob', done: (g) => g.heat >= 0.45,
  },
  {
    id: 'boil', title: 'Bring the water to a boil', say: (g) => (g.heat < 0.43 ? 'That’s not hot enough to boil. Turn the knob up to Boil.' : 'Watch the number climb to 212°F.'),
    why: 'Water boils at 212°F and never gets hotter than that. A bigger flame just makes more steam.',
    shot: { yaw: -0.3, lift: 0.72, r: 5.4, at: [0, 1.05, 0], side: 0.11 }, big: 'water', done: (g) => g.waterF >= 211,
  },
  {
    id: 'egg', title: 'Lower in an egg', say: () => 'Drag an egg into the water.', button: 'Drop it in for me', press: (g) => g.toss(),
    why: 'It’s straight from the fridge, so the whole egg is about 40°F.',
    shot: { yaw: -0.1, lift: 0.5, r: 7.3, at: [-0.55, 0.75, 0.15], side: 0.11, tall: { r: 7.6, at: [0.1, 0.75, 0.5], up: 0.07 } }, arrow: 'egg', done: (g) => focus(g)?.state === 'water',
  },
  {
    id: 'thermal', title: 'Turn on the thermal camera', say: () => 'Press Thermal to see heat as color.',
    why: 'Blue is cold. Yellow is boiling hot. Time is paused until you’re ready.',
    shot: { yaw: 0.22, lift: 0.34, r: 6, at: [0, 0.85, 0], side: 0.1 }, spotlight: 'thermal', done: (g) => g.lookTarget === 1,
  },
  {
    id: 'watch', title: 'Watch the heat move in', say: (g) => (g.waterF < 170 ? COLD : 'Wait until the white says Firm. Point at the egg to measure any layer.'),
    why: 'Heat soaks in from the shell, one layer at a time, so the middle is always last.',
    shot: { yaw: 0.06, lift: 0.17, r: 4.5, at: [0, 0.85, 0], side: 0.02, tall: { r: 5.2, up: -0.01 } }, big: 'clock', rate: () => 0.75, done: (g) => focus(g)?.log.at(-1)?.[1] >= 160.5,
  },
  {
    id: 'lift', title: 'Take it out', say: (g, goal) => (g.waterF < 170 ? COLD : GOALS[goal].take), button: 'Take it out', press: (g) => g.lift(),
    why: 'Take it out a little early: heat already in the egg keeps moving inward for a while.',
    shot: { yaw: -0.08, lift: 0.22, r: 5.6, at: [0.1, 0.95, 0], side: 0.02, tall: { r: 6, at: [0, 0.85, 0], up: 0.025 } }, big: 'clock', arrow: 'lift',
    rate: (g, goal) => GOALS[goal].rate(focus(g)?.egg.T[0] ?? 0), done: (g) => ['toBowl', 'cooling', 'ready'].includes(focus(g)?.state),
  },
  {
    id: 'ice', title: 'Cool it in ice water', say: () => 'Leave it in until it’s cool.',
    why: 'Out of the pot, the hot outside keeps cooking the middle. Ice water stops that.',
    shot: { yaw: 0.34, lift: 0.6, r: 4.5, at: [2.6, 0.4, 0.1], side: 0.1 }, done: (g) => focus(g)?.state === 'ready',
  },
  {
    id: 'open', title: 'Open it up', say: () => 'Tap the egg.', button: 'Open it for me', press: (g) => g.open(),
    why: 'Once egg turns firm, cooling it can’t turn it back.',
    shot: { yaw: 0.2, lift: 0.5, r: 4.2, at: [2.6, 0.5, 0.2], side: 0.1 }, arrow: 'tap', done: (g) => ['toPlate', 'open'].includes(focus(g)?.state),
  },
  { id: 'result', big: 'result', shot: { yaw: 0.02, lift: 0.92, r: 2.9, at: [2.5, 0.36, 3.12], side: 0.12, tall: { r: 3.3, up: 0.14 } } },
];
export const COUNT = STEPS.length - 2; // the start and the result aren't numbered

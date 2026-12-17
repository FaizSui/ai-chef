// Egg Heat Lab model: heat conducting into a sphere, from the outside in.
// Real numbers (see SCIENCE.md): egg thermal diffusivity about 1.4–1.5e-7 m²/s,
// fridge-cold egg (40°F) into boiling water (212°F). The egg is treated as a
// ball with the same volume, which is the usual textbook simplification.

export const SIZES = [
  { id: 'small', text: 'Small', radius: 0.0195 },
  { id: 'large', text: 'Large', radius: 0.0215 },
  { id: 'jumbo', text: 'Jumbo', radius: 0.024 },
];

const ALPHA = 1.5e-7; // m²/s
const N = 32; // rings from center (0) to shell (N)
export const YOLK_FRACTION = 0.62; // yolk radius / egg radius
export const START_F = 40;
export const BOIL_F = 212;
export const ICE_F = 33;
export const WHITE_SET_F = 160; // white sets gradually from about 140°F (cloudy) to 180°F (firm)
export const YOLK_SET_F = 158; // yolk is firm around 70°C
export const YOLK_THICK_F = 149; // and thick, "jammy", from about 65°C
export const LAB_SPEED = 40; // lab seconds per real second
export const MAX_SECONDS = 20 * 60;
export const ICE_SECONDS = 90; // time in the ice bath before we cut it open

export function createEgg(sizeId) {
  const size = SIZES.find((s) => s.id === sizeId) ?? SIZES[1];
  const T = new Float64Array(N + 1).fill(START_F);
  return { radius: size.radius, T, max: Float64Array.from(T), hot: 0 };
}

/** Advance the egg by dt seconds with the outside held at `outsideF`. */
export function heat(egg, dt, outsideF) {
  const dr = egg.radius / N;
  const limit = (0.15 * dr * dr) / ALPHA; // keeps the center update stable (k ≤ 1/6)
  const steps = Math.max(1, Math.ceil(dt / limit));
  const h = dt / steps;
  const k = (ALPHA * h) / (dr * dr);
  const { T } = egg;
  const next = new Float64Array(N + 1);
  const yolkEdge = Math.round(YOLK_FRACTION * N);
  for (let s = 0; s < steps; s++) {
    next[0] = T[0] + 6 * k * (T[1] - T[0]);
    for (let i = 1; i < N; i++) {
      next[i] = T[i] + k * (T[i + 1] - 2 * T[i] + T[i - 1] + (T[i + 1] - T[i - 1]) / i);
    }
    next[N] = outsideF;
    T.set(next);
    for (let i = 0; i <= N; i++) if (T[i] > egg.max[i]) egg.max[i] = T[i];
    // Time the yolk's outside spends very hot: that's what makes the green ring.
    if (T[yolkEdge] > 194) egg.hot += h;
  }
  return egg;
}

export const ringCount = N;

/** What you see when you cut the egg open. */
export function judge(egg) {
  const yolkEdge = Math.round(YOLK_FRACTION * N);
  const whiteInner = egg.max[yolkEdge + 1];
  const center = egg.max[0];
  if (whiteInner < WHITE_SET_F) return 'runny-white';
  if (egg.hot > 150) return 'green';
  if (center >= YOLK_SET_F) return 'hard';
  if (center >= YOLK_THICK_F) return 'fudgy';
  return 'jammy';
}

export const GOAL = 'jammy';

/** Minutes in boiling water until the yolk center is firm, for the "how long?" answer. */
export function minutesToHard(sizeId) {
  const egg = createEgg(sizeId);
  for (let t = 1; t <= MAX_SECONDS; t++) {
    heat(egg, 1, BOIL_F);
    if (egg.T[0] >= YOLK_SET_F) return t / 60;
  }
  return null;
}

export const predictions = [
  { id: '3', text: 'About 3 minutes' },
  { id: '10', text: 'About 10 minutes' },
  { id: '25', text: 'About 25 minutes' },
];

export function explain(id, minutes, sizeText) {
  const hard = `A ${sizeText.toLowerCase()} egg needs about ${Math.round(minutes)} minutes for the yolk to set all the way to the middle.`;
  switch (id) {
    case 'runny-white':
      return {
        title: 'The white is still runny',
        text: `Heat only had time to cook the outside. The white near the yolk never got hot enough to set. ${hard}`,
      };
    case 'jammy':
      return {
        title: 'Firm white, runny yolk',
        text: `The white set all the way through, but the heat hadn’t reached the middle of the yolk yet, so it’s still soft and golden. ${hard}`,
      };
    case 'fudgy':
      return {
        title: 'Almost hard',
        text: `The yolk is thick and fudgy all the way through, but not quite firm. A little more time and it would be hard-boiled. ${hard}`,
      };
    case 'hard':
      return {
        title: 'Hard-boiled',
        text: `Heat reached the very middle, so the whole yolk is firm and pale. ${hard}`,
      };
    default:
      return {
        title: 'Overcooked, with a green ring',
        text: `The outside of the yolk stayed very hot for a long time. Iron from the yolk and sulfur from the white reacted and made a gray-green ring. It’s safe to eat, just not pretty. ${hard}`,
      };
  }
}

export const toF = (v) => Math.round(v);
export function formatClock(sec) {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

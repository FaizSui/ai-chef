// How high the water stands in a tipped jug. The jug is filled with sample
// points; tip it, sort the points by height, and the lowest ones are the water.
// That way the same amount of water looks right at any angle, and it reaches
// the lip exactly when it should.

export const H = 1.12;
export const MID = H / 2; // the jug turns around its middle
export const SPOUT = { x: -0.7, y: MID - 0.02 };
const BOTTOM = 0.085;
const FULL = 0.95; // how high the water stands when you pick the jug up
const N = 1600;

const points = Array.from({ length: N }, (_, i) => {
  const y = BOTTOM + ((i + 0.5) / N) * (H - 0.01 - BOTTOM);
  const r = (0.415 + 0.055 * (y / H)) * Math.sqrt((i * 0.7548776662) % 1);
  const a = i * 2.399963;
  return [Math.cos(a) * r, y - MID];
});
const FULL_SHARE = (FULL - BOTTOM) / (H - 0.01 - BOTTOM);
const heights = new Float32Array(N);

/** Height of the surface above the jug's middle, or null when it's empty. left: 1 = as full as it starts, 0 = empty. */
export function waterLevel(left, tilt) {
  const s = Math.sin(tilt);
  const c = Math.cos(tilt);
  for (let i = 0; i < N; i++) heights[i] = points[i][0] * s + points[i][1] * c;
  heights.sort();
  const at = Math.max(0, Math.min(1, left)) * FULL_SHARE * N;
  if (at < 1) return null;
  const k = Math.min(N - 2, Math.floor(at));
  return heights[k] + (heights[k + 1] - heights[k]) * (at - k);
}

export const lipHeight = (tilt) => SPOUT.x * Math.sin(tilt) + SPOUT.y * Math.cos(tilt);

// How far it must be tipped before this much water reaches the lip.
const STEPS = 24;
const table = Array.from({ length: STEPS + 1 }, (_, i) => {
  const left = Math.max(0.012, i / STEPS);
  for (let tilt = 0; tilt < 1.9; tilt += 0.01) if (waterLevel(left, tilt) >= lipHeight(tilt)) return tilt;
  return 1.9;
});
export function pourTilt(left) {
  const at = Math.max(0, Math.min(1, left)) * STEPS;
  const k = Math.min(STEPS - 1, Math.floor(at));
  return table[k] + (table[k + 1] - table[k]) * (at - k);
}

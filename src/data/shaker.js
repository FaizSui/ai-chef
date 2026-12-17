// Shaker Lab model. It is a cartoon of real behavior, tuned so the comparisons
// come out right (see SCIENCE.md), not a measured simulation.
//
// A jar holds oil on top of vinegar. Shaking breaks the oil into droplets
// (`size`, 1 = one big layer). After shaking, droplets float up and the jar
// separates (`apart`, 0 = fully mixed, 1 = two clear layers). Bigger droplets
// float up much faster (speed grows with size squared). Without an emulsifier
// droplets bump, merge and grow. Mustard coats them so they barely merge, and
// lets shaking make smaller droplets. Honey and mustard thicken the vinegar,
// which slows everything down.

export const LAB_SECONDS = 600; // the lab watches for 10 minutes of "jar time"
export const GOAL_MIXED = 0.6; // your jar must still be 60% mixed after 10 minutes

const RISE = 0.15; // how fast the biggest droplets separate, per jar-second
const MERGE = 0.035; // how fast droplets grow by merging, per jar-second
const SHAKE_TIME = 1; // seconds of shaking to shrink droplets by about two thirds

export function jarProps({ mustard = false, honey = false } = {}) {
  return {
    smallest: mustard ? 0.035 : 0.12,
    merge: mustard ? MERGE * 0.001 : MERGE,
    thick: (mustard ? 1.5 : 1) * (honey ? 2 : 1),
  };
}

/** The jar right after `hold` seconds of shaking. */
export function afterShake(hold, props) {
  return {
    apart: Math.exp(-3 * hold),
    size: props.smallest + (1 - props.smallest) * Math.exp(-hold / SHAKE_TIME),
  };
}

/** Advance a jar by dt jar-seconds. */
export function settle(state, dt, props) {
  let { apart, size } = state;
  const steps = Math.max(1, Math.ceil(dt / 0.5));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    size = Math.min(1, size + (props.merge / props.thick) * (1 - apart) * h);
    apart = 1 - (1 - apart) * Math.exp(-((RISE * size * size) / props.thick) * h);
  }
  return { apart, size };
}

/** The whole run, used for the result: how mixed the jar is at the end and when it came apart. */
export function runJar(hold, ingredients) {
  const props = jarProps(ingredients);
  let s = afterShake(hold, props);
  let separatedAt = null;
  for (let t = 0; t < LAB_SECONDS; t += 1) {
    s = settle(s, 1, props);
    if (separatedAt === null && s.apart >= 0.8) separatedAt = t + 1;
  }
  return { mixed: 1 - s.apart, separatedAt };
}

/** Lab-time clock: 10x for the first 6 seconds, then faster, reaching 10 minutes at 14 seconds. */
export function jarTime(real) {
  if (real <= 6) return real * 10;
  return Math.min(LAB_SECONDS, 60 + (real - 6) * ((LAB_SECONDS - 60) / 8));
}
export const WATCH_SECONDS = 14;

export function formatClock(sec) {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatDuration(sec) {
  if (sec < 60) return `${Math.max(5, Math.round(sec / 5) * 5)} seconds`;
  const m = Math.round(sec / 60);
  return m === 1 ? 'about a minute' : `about ${m} minutes`;
}

export const predictions = [
  { id: 'mine', text: 'My jar will stay mixed longer.' },
  { id: 'plain', text: 'The plain jar will stay mixed longer.' },
  { id: 'same', text: 'They’ll come apart at the same time.' },
];

/** Compare the plain jar with yours after the same shake. */
export function outcome(hold, mine) {
  const plain = runJar(hold, {});
  const yours = runJar(hold, mine);
  const added = mine.mustard || mine.honey;
  let id;
  if (!added) id = 'same';
  else if (mine.mustard && yours.mixed >= GOAL_MIXED) id = 'stayed';
  else if (mine.mustard) id = 'short-shake';
  else id = 'honey';
  const guess = !added ? 'same' : 'mine';
  return { id, guess, plain, yours };
}

export function explain(result) {
  const plainTime = result.plain.separatedAt
    ? `The plain jar came apart in ${formatDuration(result.plain.separatedAt)}.`
    : 'Even the plain jar stayed mixed.';
  const pct = Math.round(result.yours.mixed * 100);
  switch (result.id) {
    case 'same':
      return {
        title: 'Two plain jars',
        text: `${plainTime} With nothing added, your jar is just like it, so it did the same thing. Add mustard or honey to your jar and try again.`,
      };
    case 'honey':
      return {
        title: 'Honey slowed it down',
        text: `${plainTime} Yours took ${result.yours.separatedAt ? formatDuration(result.yours.separatedAt) : 'longer'}. Honey makes the vinegar thicker, so the oil droplets float up more slowly. But they still bumped into each other and merged, so your jar came apart too.`,
      };
    case 'short-shake':
      return {
        title: 'Mustard needs a good shake',
        text: `${plainTime} Your jar was only ${pct}% mixed after 10 minutes. A quick shake leaves big droplets, and big droplets float up fast. Shake longer to break the oil into tinier droplets for the mustard to coat.`,
      };
    default:
      return {
        title: 'It stayed mixed',
        text: `${plainTime} Your jar was still ${pct}% mixed after 10 minutes. The mustard coated the tiny oil droplets, so they bounced off each other instead of merging. You made an emulsion that lasts.`,
      };
  }
}

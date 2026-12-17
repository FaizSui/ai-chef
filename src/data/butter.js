// Butter Lab model. Illustrative, tuned to match what cooks see (SCIENCE.md):
// butter melts, sizzles while its water boils off (stuck near 212°F), goes
// quiet, then its milk solids brown fast and can burn. The pan holds heat, so
// the butter keeps cooking for a few seconds after you take it off.

export const HEATS = [
  { id: 'low', text: 'Low', target: 330 },
  { id: 'medium', text: 'Medium', target: 360 },
  { id: 'high', text: 'High', target: 440 },
];

export const ROOM_F = 70;
export const LAB_SPEED = 15; // lab seconds per real second
export const MAX_SECONDS = 15 * 60;

const PAN_RATE = 0.012; // how fast the pan follows the burner
const COOL_RATE = 0.02; // how fast the pan cools once it's off the heat
const TO_BUTTER = 0.035; // how fast heat flows from pan to butter
const BOIL_OFF = 0.0034; // water boiled away per degree of extra heat
const BROWN = 0.012; // browning speed at 290°F
const PAN_LOAD = 0.8; // the pan and butter share heat

export function createButter() {
  return { pan: ROOM_F, T: 40, water: 1, brown: 0, time: 0, onHeat: true };
}

export function cook(s, dt, heatId) {
  const target = HEATS.find((h) => h.id === heatId)?.target ?? 360;
  const steps = Math.max(1, Math.ceil(dt / 0.25));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    s.pan += s.onHeat ? (target - s.pan) * PAN_RATE * h : (ROOM_F - s.pan) * COOL_RATE * h;
    const flow = (s.pan - s.T) * TO_BUTTER * h;
    s.pan -= flow * PAN_LOAD; // the butter soaks heat back out of the pan
    if (s.water > 0 && s.T >= 212 && flow > 0) {
      // While water is boiling off, the heat goes into making steam, not raising the temperature.
      s.T = 212;
      s.water = Math.max(0, s.water - flow * BOIL_OFF);
    } else {
      s.T += flow;
    }
    if (s.T > 250) s.brown += BROWN * Math.exp((s.T - 290) / 22) * h;
    if (s.onHeat) s.time += h;
  }
  return s;
}

/** The stage you'd see in the pan. */
export function stage(s) {
  if (s.T < 95 && s.water === 1) return 'solid';
  if (s.water > 0 && s.T >= 212) return 'sizzling';
  if (s.water > 0) return 'melted';
  if (s.brown < 0.15) return 'quiet';
  if (s.brown < 0.45) return 'golden';
  if (s.brown < 0.8) return 'brown';
  if (s.brown < 1) return 'dark';
  return 'burnt';
}

export const STAGE_TEXT = {
  solid: 'Melting',
  melted: 'Melted',
  sizzling: 'Sizzling and foaming',
  quiet: 'Quiet',
  golden: 'Golden',
  brown: 'Nutty brown',
  dark: 'Dark brown',
  burnt: 'Burnt',
};

/** Result once the butter has cooled enough to stop browning. */
export function judge(s) {
  if (s.water > 0) return 'still-wet';
  if (s.brown < 0.45) return 'pale';
  if (s.brown < 0.8) return 'brown';
  if (s.brown < 1) return 'dark';
  return 'burnt';
}
export const GOAL = 'brown';

export const predictions = [
  { id: 'up', text: 'The temperature keeps climbing the whole time.' },
  { id: 'stuck', text: 'The temperature gets stuck for a while, then climbs.' },
  { id: 'down', text: 'The temperature goes down when it starts to sizzle.' },
];

export function explain(id) {
  switch (id) {
    case 'still-wet':
      return {
        title: 'Still sizzling',
        text: 'There was still water in the butter, so it couldn’t get hotter than 212°F. Browning needs higher temperatures. Wait until the sizzling stops.',
      };
    case 'pale':
      return {
        title: 'Not brown yet',
        text: 'The water was gone, but the milk solids only started to turn golden. A few more seconds and they would have browned.',
      };
    case 'brown':
      return {
        title: 'Perfect brown butter',
        text: 'The milk solids turned nutty brown without burning. Their proteins and sugars reacted in the heat, the Maillard reaction, and made new toasty flavors.',
      };
    case 'dark':
      return {
        title: 'A little too dark',
        text: 'The specks went past brown. The pan was still hot after you took it off, so the butter kept cooking. Next time take it off a moment sooner.',
      };
    default:
      return {
        title: 'Burnt',
        text: 'Once the water is gone, butter browns fast, and the milk solids went from brown to black. Burnt butter tastes bitter. Try a lower heat so it browns more slowly.',
      };
  }
}

export function formatClock(sec) {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

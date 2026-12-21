// What the magnifier shows: water molecules at the bottom of the pot.
//
// The rules follow the real thing. Warmer water means faster molecules. At the
// boiling point the speed stops rising, and heat goes into pulling molecules away
// from their neighbors instead. Those become gas and fill a bubble, which grows
// and floats off. Nothing here can break a molecule apart.
// Sizes are in lens radii: the lens is a circle of radius 1, with y pointing down.

export const BOILS = 211.5; // the water reads 212 from here on
export const PLATE = 0.72; // the hot bottom of the pot
const EDGE = 1.26; // molecules live a little past the glass, so none pop into view
const COUNT = 136;
const APART = 0.2; // how close neighbors sit in the liquid
const FULL = 13; // molecules in a bubble when it lets go of the bottom
const DRAG = 7;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// Small repeatable random numbers, so a test sees the same run every time.
function dice(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Typical speed along one axis. The rise from cold to boiling is exaggerated so it can be seen. */
export const speedAt = (tempF) => 0.07 + 0.3 * clamp((tempF - 60) / (212 - 60), 0, 1);

/** Molecules pulled free each second. Zero until the water boils, then set by the flame. */
export const freedAt = (tempF, flame) => (tempF < BOILS ? 0 : 0.8 + 10 * flame ** 2);

export function createWater(seed = 7) {
  const random = dice(seed);
  const molecules = [];
  for (let y = -EDGE; y < PLATE; y += APART * 0.8) {
    for (let x = -EDGE; x < EDGE; x += APART * 0.93) {
      if (Math.hypot(x, y) < EDGE - 0.05 && molecules.length < COUNT) {
        molecules.push({ x: x + random() * 0.05, y: y + random() * 0.05, vx: 0, vy: 0, a: random() * 6.28, spin: 0, bubble: null, glow: 0 });
      }
    }
  }
  return { random, molecules, bubbles: [], energy: 0, freed: 0 };
}

const normal = (random) => Math.sqrt(-2 * Math.log(random() + 1e-9)) * Math.cos(6.2832 * random());
const sizeFor = (n) => 0.1 + 0.092 * Math.sqrt(n);

function free(w) {
  let b = w.bubbles.find((o) => !o.loose);
  if (!b) {
    b = { x: (w.random() - 0.5) * 0.8, y: PLATE, r: 0.04, n: 0, vy: 0, loose: false };
    w.bubbles.push(b);
  }
  // the liquid molecule closest to the bubble is the one that gets away
  let pick = null;
  let best = Infinity;
  for (const m of w.molecules) {
    if (m.bubble) continue;
    const d = Math.hypot(m.x - b.x, m.y - b.y);
    if (d < best) (best = d), (pick = m);
  }
  if (!pick) return;
  pick.bubble = b;
  pick.glow = 1;
  b.n += 1;
  w.freed += 1;
  if (b.n >= FULL) b.loose = true;
}

function advance(w, tempF, flame, dt) {
  const { molecules, random } = w;
  const v = speedAt(tempF);
  w.energy += freedAt(tempF, flame) * dt;
  while (w.energy >= 1) {
    w.energy -= 1;
    free(w);
  }

  for (const b of w.bubbles) {
    b.r += (sizeFor(b.n) - b.r) * Math.min(1, dt * 7);
    if (b.loose) {
      b.vy -= 1.5 * dt;
      b.y += b.vy * dt;
    } else b.y = PLATE - b.r * 0.86;
  }

  const kick = Math.sqrt(2 * DRAG * v * v * dt);
  for (const m of molecules) {
    m.glow = Math.max(0, m.glow - dt * 1.3);
    m.spin += (-3 * m.spin * dt) + normal(random) * v * 9 * Math.sqrt(dt);
    m.a += m.spin * dt;
    if (m.bubble) continue;
    // jostled by neighbors all the time, which is what being a liquid is like
    m.vx += -DRAG * m.vx * dt + normal(random) * kick;
    m.vy += -DRAG * m.vy * dt + normal(random) * kick;
  }
  for (let i = 0; i < molecules.length; i++) {
    const p = molecules[i];
    if (p.bubble) continue;
    for (let j = i + 1; j < molecules.length; j++) {
      const q = molecules[j];
      if (q.bubble) continue;
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > APART * APART || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = ((APART - d) / d) * 0.5 * Math.min(1, dt * 26);
      p.x -= dx * push;
      p.y -= dy * push;
      q.x += dx * push;
      q.y += dy * push;
    }
  }
  for (const m of molecules) {
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    const b = m.bubble;
    if (b) {
      // gas: straight lines until it meets the bubble's wall
      m.y += b.vy * dt;
      const speed = Math.hypot(m.vx, m.vy) || 1;
      const wanted = v * 1.5;
      m.vx *= 1 + (wanted / speed - 1) * Math.min(1, dt * 6);
      m.vy *= 1 + (wanted / speed - 1) * Math.min(1, dt * 6);
      const dx = m.x - b.x;
      const dy = m.y - b.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const room = Math.max(0.01, b.r - 0.075);
      if (d > room) {
        const nx = dx / d;
        const ny = dy / d;
        const out = m.vx * nx + m.vy * ny;
        if (out > 0) (m.vx -= 2 * out * nx), (m.vy -= 2 * out * ny);
        const pull = (d - room) * Math.min(1, dt * 9);
        m.x -= nx * pull;
        m.y -= ny * pull;
      }
      continue;
    }
    for (const o of w.bubbles) {
      const dx = m.x - o.x;
      const dy = m.y - o.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const gap = o.r + 0.075 - d;
      if (gap > 0) {
        m.x += (dx / d) * gap * Math.min(1, dt * 22);
        m.y += (dy / d) * gap * Math.min(1, dt * 22);
      }
    }
    if (m.y > PLATE - 0.07) m.y += (PLATE - 0.07 - m.y) * Math.min(1, dt * 26);
    const d = Math.hypot(m.x, m.y);
    if (d > EDGE) {
      m.x *= EDGE / d;
      m.y *= EDGE / d;
    }
  }

  // A bubble that has floated out of view takes its molecules with it, and
  // fresh liquid comes in from the sides.
  w.bubbles = w.bubbles.filter((b) => {
    if (b.y > -EDGE - b.r) return true;
    for (const m of molecules) {
      if (m.bubble !== b) continue;
      const side = random() < 0.5 ? -1 : 1;
      const a = -0.5 + random() * 1.1;
      Object.assign(m, { bubble: null, x: side * Math.cos(a) * (EDGE - 0.01), y: Math.sin(a) * (EDGE - 0.01), vx: 0, vy: 0, glow: 0 });
    }
    return false;
  });
}

/** Move everything forward by dt seconds, in small even steps. */
export function stepWater(w, { tempF, flame }, dt) {
  const n = Math.max(1, Math.ceil(dt / 0.009));
  for (let i = 0; i < n; i++) advance(w, tempF, flame, dt / n);
}

const H = [-0.91, 0.91]; // the two hydrogens sit 104.5 degrees apart
/** Draw it into a square canvas of `size` pixels. `labels` names the liquid and the gas. */
export function drawWater(ctx, w, { size, flame, labels }) {
  const R = size / 2;
  const at = (x) => R + x * R;
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath();
  ctx.arc(R, R, R, 0, 7);
  ctx.clip();
  ctx.fillStyle = '#1f7f9e';
  ctx.fillRect(0, 0, size, size);

  for (const b of w.bubbles) {
    ctx.beginPath();
    ctx.arc(at(b.x), at(b.y), b.r * R, 0, 7);
    ctx.fillStyle = '#d3edf2';
    ctx.fill();
    ctx.lineWidth = R * 0.022;
    ctx.strokeStyle = '#f7fdfe';
    ctx.stroke();
  }

  // the bottom of the pot, glowing with the flame under it
  const glow = ctx.createLinearGradient(0, at(PLATE - 0.2), 0, size);
  glow.addColorStop(0, 'rgba(255, 140, 30, 0)');
  glow.addColorStop(0.55, `rgba(255, 140, 30, ${(0.75 * flame).toFixed(3)})`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, at(PLATE - 0.2), size, R);
  ctx.fillStyle = '#16262b';
  ctx.fillRect(0, at(PLATE), size, R);

  for (const m of w.molecules) {
    const x = at(m.x);
    const y = at(m.y);
    if (m.glow > 0) {
      ctx.beginPath();
      ctx.arc(x, y, R * (0.1 + 0.05 * (1 - m.glow)), 0, 7);
      ctx.fillStyle = `rgba(255, 178, 26, ${(0.85 * m.glow).toFixed(3)})`;
      ctx.fill();
    }
    ctx.lineWidth = R * 0.011;
    ctx.strokeStyle = '#12313a';
    for (const h of H) {
      ctx.beginPath();
      ctx.arc(x + Math.sin(m.a + h) * R * 0.063, y + Math.cos(m.a + h) * R * 0.063, R * 0.037, 0, 7);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, y, R * 0.058, 0, 7);
    ctx.fillStyle = '#e4483a';
    ctx.fill();
    ctx.stroke();
  }

  if (labels) {
    const tag = (text, x, y) => {
      ctx.font = `700 ${Math.round(R * 0.125)}px "Gabarito Variable", sans-serif`;
      const wide = ctx.measureText(text).width + R * 0.12;
      ctx.fillStyle = '#0b1b1f';
      ctx.beginPath();
      ctx.roundRect(x - wide / 2, y - R * 0.1, wide, R * 0.2, R * 0.06);
      ctx.fill();
      ctx.fillStyle = '#fbf1e0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + R * 0.008);
    };
    const big = w.bubbles.filter((b) => b.r > 0.3 && b.y > -0.75).sort((a, b) => b.y - a.y)[0];
    if (big) tag('gas', at(big.x), at(big.y));
    const left = !big || big.x > 0;
    tag('liquid', at(left ? -0.6 : 0.6), at(-0.42));
  }
  ctx.restore();
}

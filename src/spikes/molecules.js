// The water in the cut-open pot, as molecules.
//
// The rules follow the real thing. Warmer water means faster molecules. At the
// boiling point the speed stops rising, and heat goes into pulling molecules away
// from their neighbors instead. Those are gas: they fill a bubble, rise with it,
// and fly out of the pot when it pops. Nothing here can break a molecule apart.
// Half the width of the water is 1. y points down, with the surface at 0.

export const BOILS = 211.5; // the water reads 212 from here on
export const DEPTH = 0.72; // the pot's floor
export const TOP = -1.0; // gas is gone from view above this
const SIDE = 1.12; // molecules live a little past the opening, so none pop into view
const COUNT = 76;
const APART = 0.166; // how close neighbors sit in the liquid
const FULL = 6; // molecules in a bubble when it lets go of the bottom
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
export const speedAt = (tempF) => 0.05 + 0.24 * clamp((tempF - 60) / (212 - 60), 0, 1);

/** Molecules pulled free each second. Zero until the water boils, then set by the flame. */
export const freedAt = (tempF, flame) => (tempF < BOILS ? 0 : 0.6 + 8 * flame ** 2);

export function createWater(seed = 7) {
  const random = dice(seed);
  const molecules = Array.from({ length: COUNT }, () => ({
    x: (random() * 2 - 1) * SIDE, y: random() * DEPTH, vx: 0, vy: 0, a: random() * 6.28, spin: 0, bubble: null, air: false, glow: 0,
  }));
  const w = { random, molecules, bubbles: [], energy: 0, freed: 0 };
  for (let i = 0; i < 150; i++) advance(w, 60, 0, 0.009); // let them settle into place
  return w;
}

const normal = (random) => Math.sqrt(-2 * Math.log(random() + 1e-9)) * Math.cos(6.2832 * random());
const sizeFor = (n) => 0.05 + 0.068 * Math.sqrt(n);

function free(w) {
  let b = w.bubbles.find((o) => !o.loose);
  if (!b) {
    b = { x: (w.random() - 0.5) * 1.5, y: DEPTH, r: 0.03, n: 0, vy: 0, loose: false };
    w.bubbles.push(b);
  }
  // the liquid molecule closest to the bubble is the one that gets away
  let pick = null;
  let best = Infinity;
  for (const m of w.molecules) {
    if (m.bubble || m.air) continue;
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
      b.vy = Math.max(-0.75, b.vy - 1.3 * dt);
      b.y += b.vy * dt;
    } else b.y = DEPTH - b.r * 0.86;
  }

  const kick = Math.sqrt(2 * DRAG * v * v * dt);
  for (const m of molecules) {
    m.glow = Math.max(0, m.glow - dt * 1.2);
    m.spin += -3 * m.spin * dt + normal(random) * v * 13 * Math.sqrt(dt);
    m.a += m.spin * dt;
    if (m.bubble || m.air) continue;
    // jostled by neighbors all the time, which is what being a liquid is like
    m.vx += -DRAG * m.vx * dt + normal(random) * kick;
    m.vy += -DRAG * m.vy * dt + normal(random) * kick;
  }
  for (let i = 0; i < molecules.length; i++) {
    const p = molecules[i];
    if (p.bubble || p.air) continue;
    for (let j = i + 1; j < molecules.length; j++) {
      const q = molecules[j];
      if (q.bubble || q.air) continue;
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
    if (m.air) {
      // out of the pot: drifting up and away, with nothing holding it
      m.vy += (-0.62 - m.vy) * dt * 1.6;
      m.vx += normal(random) * 0.3 * Math.sqrt(dt) - m.vx * dt * 1.4;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.y < TOP) {
        // fresh liquid comes in from the side, so the pot doesn't run dry
        const side = random() < 0.5 ? -1 : 1;
        Object.assign(m, { air: false, x: side * SIDE, y: 0.1 + random() * (DEPTH - 0.2), vx: 0, vy: 0, glow: 0 });
      }
      continue;
    }
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    const b = m.bubble;
    if (b) {
      // gas: straight lines until it meets the bubble's wall
      m.y += b.vy * dt;
      const speed = Math.hypot(m.vx, m.vy) || 1;
      const k = 1 + ((v * 1.5) / speed - 1) * Math.min(1, dt * 6);
      m.vx *= k;
      m.vy *= k;
      const dx = m.x - b.x;
      const dy = m.y - b.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const room = Math.max(0.01, b.r - 0.06);
      if (d > room) {
        const nx = dx / d;
        const ny = dy / d;
        const out = m.vx * nx + m.vy * ny;
        if (out > 0) (m.vx -= 2 * out * nx), (m.vy -= 2 * out * ny);
        const pull = (d - room) * Math.min(1, dt * 11);
        m.x -= nx * pull;
        m.y -= ny * pull;
      }
      continue;
    }
    for (const o of w.bubbles) {
      const dx = m.x - o.x;
      const dy = m.y - o.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const gap = o.r + 0.065 - d;
      if (gap > 0) {
        m.x += (dx / d) * gap * Math.min(1, dt * 22);
        m.y += (dy / d) * gap * Math.min(1, dt * 22);
      }
    }
    const hold = Math.min(1, dt * 26);
    if (m.y > DEPTH - 0.07) m.y += (DEPTH - 0.07 - m.y) * hold;
    if (m.y < 0.055) m.y += (0.055 - m.y) * hold;
    m.x = clamp(m.x, -SIDE, SIDE);
  }

  // a bubble pops at the surface and lets its molecules go
  w.bubbles = w.bubbles.filter((b) => {
    if (b.y > b.r * 0.35) return true;
    for (const m of molecules) {
      if (m.bubble !== b) continue;
      Object.assign(m, { bubble: null, air: true, vx: (m.x - b.x) * 1.2 + (random() - 0.5) * 0.3, vy: -0.45 - random() * 0.35 });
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
function drawMolecule(ctx, m, x, y, u) {
  if (m.glow > 0) {
    ctx.beginPath();
    ctx.arc(x, y, u * (0.092 + 0.035 * (1 - m.glow)), 0, 7);
    ctx.fillStyle = `rgba(255, 178, 26, ${(0.85 * m.glow).toFixed(3)})`;
    ctx.fill();
  }
  ctx.lineWidth = u * 0.008;
  ctx.strokeStyle = '#12313a';
  for (const h of H) {
    ctx.beginPath();
    ctx.arc(x + Math.sin(m.a + h) * u * 0.057, y + Math.cos(m.a + h) * u * 0.057, u * 0.034, 0, 7);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(x, y, u * 0.053, 0, 7);
  ctx.fillStyle = '#e4483a';
  ctx.fill();
  ctx.stroke();
}

/**
 * Draw it. (cx, top) is the middle of the water's surface and u the pixels in one
 * unit. `names` writes "gas" and "liquid" beside the pot, at x = names.
 */
export function drawWater(ctx, w, { cx, top, u, flame, names }) {
  const X = (x) => cx + x * u;
  const Y = (y) => top + y * u;
  const opening = () => {
    ctx.beginPath();
    ctx.roundRect(X(-1), Y(-0.09), 2 * u, (DEPTH + 0.09) * u, [u * 0.04, u * 0.04, u * 0.2, u * 0.2]);
  };
  ctx.save();
  opening();
  ctx.fillStyle = '#e9e3d6'; // the pot's inside wall, above the water
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = '#1f7f9e';
  ctx.fillRect(X(-1), Y(0), 2 * u, DEPTH * u);
  ctx.fillStyle = '#9fd4e0';
  ctx.fillRect(X(-1), Y(0), 2 * u, u * 0.014);
  const glow = ctx.createLinearGradient(0, Y(DEPTH - 0.2), 0, Y(DEPTH));
  glow.addColorStop(0, 'rgba(255, 140, 30, 0)');
  glow.addColorStop(1, `rgba(255, 140, 30, ${(0.8 * flame).toFixed(3)})`);
  ctx.fillStyle = glow;
  ctx.fillRect(X(-1), Y(DEPTH - 0.2), 2 * u, 0.2 * u);
  for (const b of w.bubbles) {
    ctx.beginPath();
    ctx.arc(X(b.x), Y(b.y), b.r * u, 0, 7);
    ctx.fillStyle = '#d3edf2';
    ctx.fill();
    ctx.lineWidth = u * 0.014;
    ctx.strokeStyle = '#f7fdfe';
    ctx.stroke();
  }
  for (const m of w.molecules) if (!m.air) drawMolecule(ctx, m, X(m.x), Y(m.y), u);
  ctx.restore();
  opening();
  ctx.lineWidth = u * 0.03;
  ctx.strokeStyle = '#fff8e7';
  ctx.stroke();

  for (const m of w.molecules) {
    if (!m.air) continue;
    ctx.globalAlpha = clamp((m.y - TOP) / 0.35, 0, 1);
    drawMolecule(ctx, m, X(m.x), Y(m.y), u);
  }
  ctx.globalAlpha = 1;

  if (names) {
    ctx.font = `400 ${Math.max(17, Math.round(u * 0.17))}px "Lilita One", "Gabarito Variable", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#0f545c';
    ctx.fillStyle = '#fff8e7';
    for (const [word, y] of [['gas', -0.45], ['liquid', 0.36]]) {
      ctx.strokeText(word, X(names), Y(y));
      ctx.fillText(word, X(names), Y(y));
    }
  }
}

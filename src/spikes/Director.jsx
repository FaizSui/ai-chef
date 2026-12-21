import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { GENTLE, mood } from './boil.js';
import { BOWL, POT_Y, SURFACE_Y } from './dims.js';

// The camera operator. Each step has a shot; changing steps flies between them in
// one smooth arc that pulls back in the middle, the way a crane shot does.

const MOVE = 1.15; // seconds
const ease = (k) => k * k * k * (k * (k * 6 - 15) + 10);

export function Director({ game, shot: base, cut, onReady, onMove }) {
  const tall = useThree(({ size }) => size.width / size.height < 1.1);
  const shot = useMemo(() => ({ up: tall ? 0.04 : 0.055, side: 0, ...base, ...(tall ? base.tall : null) }), [base, tall]);
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const s = useRef({ now: null, from: null, shot: null, k: 1, since: 0, lean: { x: 0, y: 0 }, at: new THREE.Vector3() });
  useFrame(({ camera, clock, pointer, size }, raw) => {
    const c = s.current;
    const dt = Math.min(raw, 0.1);
    if (!c.now) {
      c.now = { ...shot, at: [...shot.at] };
      c.shot = shot;
      onReady();
    }
    if (c.shot !== shot) {
      c.from = { ...c.now, at: [...c.now.at] };
      c.shot = shot;
      c.since = 0;
      c.k = still || cut ? 0.999 : 0;
      onMove(true);
    }
    if (c.k < 1) {
      c.k = Math.min(1, c.k + dt / MOVE);
      const e = ease(c.k);
      for (const key of ['yaw', 'lift', 'r', 'side', 'up']) c.now[key] = THREE.MathUtils.lerp(c.from[key], shot[key], e);
      c.now.at = shot.at.map((v, i) => THREE.MathUtils.lerp(c.from.at[i], v, e));
      // a long move pulls back further, so you keep your bearings
      const far = Math.hypot(...shot.at.map((v, i) => v - c.from.at[i])) + Math.abs(shot.yaw - c.from.yaw);
      c.now.r += Math.sin(Math.PI * e) * Math.min(1.6, 0.35 + far * 0.5);
      if (c.k === 1) onMove(false);
    }
    c.since += dt;
    const t = clock.elapsedTime;
    const follow = 1 - Math.exp(-dt * 2.5);
    c.lean.x += ((still ? 0 : pointer.x) - c.lean.x) * follow;
    c.lean.y += ((still ? 0 : pointer.y) - c.lean.y) * follow;

    const above = THREE.MathUtils.smoothstep(game.above, 0, 1);
    const drift = still ? 0 : 1;
    const yaw = c.now.yaw + c.lean.x * 0.16 + Math.sin(t * 0.27) * 0.03 * drift;
    const lift = THREE.MathUtils.lerp(c.now.lift, 1.24, above) - c.lean.y * 0.06 + Math.sin(t * 0.21 + 1) * 0.012 * drift;
    const fit = tall ? Math.min(1.68, size.height / size.width) * 0.94 : Math.max(1.14, Math.min(1.4, (1.65 * size.height) / size.width));
    const creep = 1 - 0.045 * (1 - Math.exp(-c.since / 5)) * drift; // keeps slowly pushing in
    // the recipe board takes the left side, except on the title and on phones
    const dock = game.step !== 'start' && size.width > 820 && !tall ? Math.min(390, Math.max(300, size.width * 0.27)) : 0;
    const widthFit = dock ? Math.max(1, (size.height * 1.04) / (size.width - dock)) : 1;
    const r = THREE.MathUtils.lerp(c.now.r, Math.max(c.now.r, 6.9), above) * fit * creep * widthFit;
    const [x, y, z] = c.now.at;
    camera.position.set(x + Math.sin(yaw) * Math.cos(lift) * r, y + Math.sin(lift) * r, z + Math.cos(yaw) * Math.cos(lift) * r);
    camera.lookAt(x, y, z);
    // slide the picture over to leave room for the instructions
    const w = size.width;
    const h = size.height;
    camera.setViewOffset(w, h, dock ? -dock / 2 : tall ? 0 : -w * c.now.side, dock ? h * (c.now.up - 0.055) : h * c.now.up, w, h);
  });
  return null;
}

/** Names the two halves once one of them has flipped over to the what-if egg. */
export function HalfLabels({ game, el }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const box = el.current;
    if (!box) return;
    const e = game.eggs[game.focus];
    const on = game.step === 'result' && !game.moving && game.compare && e?.flip > 0.5;
    box.classList.toggle('is-shown', Boolean(on));
    if (!on) return;
    [...box.children].forEach((label, i) => {
      v.set(e.pos.x + (i ? 0.265 : -0.265), 0.56, e.pos.z - 0.3).project(camera);
      label.style.transform = `translate(${size.width > 620 ? '-50%' : i ? '-28%' : '-72%'}, -100%) translate(${((v.x * 0.5 + 0.5) * size.width).toFixed(1)}px, ${((0.5 - v.y * 0.5) * size.height).toFixed(1)}px)`;
    });
  });
  return null;
}

const TOP = 1.15; // the level gauge runs a little past the line, so you can see going over
/** A level gauge beside the pot while pouring: the water rises in a tube next to a yellow fill line. */
export function LevelGauge({ game, el }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const box = el.current;
    if (!box) return;
    const on = game.step === 'pour' && !game.moving;
    box.classList.toggle('is-shown', on);
    if (!on) return;
    v.set(-1.85, POT_Y + 0.55, 0.3).project(camera);
    const x = Math.max(34, (v.x * 0.5 + 0.5) * size.width); // on a narrow phone, keep it on screen
    box.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${((0.5 - v.y * 0.5) * size.height).toFixed(1)}px)`;
    box.style.setProperty('--level', `${(Math.min(TOP, game.level ?? game.fill) / TOP * 100).toFixed(2)}%`);
    box.style.setProperty('--line', `${(100 / TOP).toFixed(2)}%`);
  });
  return null;
}

/** The bubble gauge, pinned to the front of the pot while you're keeping it gentle. */
export function BoilGauge({ game, el }) {
  const at = useRef(0);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const box = el.current;
    if (!box) return;
    const on = game.step === 'boil' && !game.moving && game.lab === 'gentle';
    box.classList.toggle('is-shown', on);
    if (!on) return;
    v.set(0, POT_Y + 0.5, 1.15).project(camera);
    box.style.transform = `translate(-50%, -50%) translate(${((v.x * 0.5 + 0.5) * size.width).toFixed(1)}px, ${((0.5 - v.y * 0.5) * size.height).toFixed(1)}px)`;
    const part = (n) => `${Math.min(100, Math.max(0, (n / 1.05) * 100)).toFixed(1)}%`;
    box.style.setProperty('--lo', part(GENTLE[0]));
    box.style.setProperty('--hi', part(GENTLE[1]));
    // while it heats up, the marker climbs with the temperature, right to the edge of gentle
    const warming = game.pot.boiled ? 0 : Math.max(0, Math.min(1, (game.waterF - 75) / 133)) * (GENTLE[0] - 0.02);
    at.current += (Math.max(warming, game.boil.current) - at.current) * 0.16;
    box.style.setProperty('--at', part(at.current));
    box.style.setProperty('--hold', game.pot.hold.toFixed(3));
    box.dataset.mood = mood(game);
  });
  return null;
}

/** Draws the "drag this there" arrow and the "tap here" ring over the scene. */
export function Pointers({ game, kind, svg }) {
  const v = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3() }), []);
  useFrame(({ camera, size }) => {
    const el = svg.current;
    if (!el) return;
    const px = (p) => {
      p.project(camera);
      return [(p.x * 0.5 + 0.5) * size.width, (0.5 - p.y * 0.5) * size.height];
    };
    const path = el.querySelector(':scope > path');
    const ring = el.querySelector(':scope > circle');
    if (kind === 'knob') {
      // a curved arrow around the knob, the way it turns
      el.classList.toggle('is-shown', !game.moving && !game.turning && game.heat < 0.06);
      ring.setAttribute('cx', -999);
      const [cx, cy] = px(v.a.copy(game.knobPos));
      const [ex] = px(v.b.copy(game.knobPos).setX(0.76));
      const r = Math.abs(ex - cx);
      const p = (deg) => `${cx + Math.cos((deg * Math.PI) / 180) * r} ${cy + Math.sin((deg * Math.PI) / 180) * r * 0.86}`;
      path.setAttribute('d', `M${p(-215)}A${r} ${r * 0.86} 0 1 1 ${p(32)}`);
      return;
    }
    if (kind === 'jug') {
      const jug = game.jug;
      const on = Boolean(jug?.pos && jug.mode === 'home' && jug.away < 0.1 && !game.moving);
      el.classList.toggle('is-shown', on);
      if (!on) return;
      const a = px(v.a.copy(jug.pos));
      const b = px(v.b.set(0.5, 2.5, 0.1));
      ring.setAttribute('cx', a[0]);
      ring.setAttribute('cy', a[1]);
      path.setAttribute('d', `M${a[0]} ${a[1] - 50}Q${a[0]} ${b[1] - 20} ${b[0]} ${b[1]}`);
      return;
    }
    const egg = kind === 'egg' ? game.eggs.find((e) => e.state === 'home') : game.eggs[game.focus];
    const busy = game.moving || (kind === 'split' && egg?.autoSplit) || (kind === 'stir' && (egg?.ice?.auto || egg?.state !== 'cooling' || egg?.ice?.progress >= 1)) || (game.step === 'peel' && (game.peel?.touched || egg?.state !== 'plated')) || game.gesture || game.heatPointer !== null || game.autoHeat || game.eggs.some((e) => e.state === 'held' || e.path);
    el.classList.toggle('is-shown', Boolean(kind && egg && !busy));
    if (!kind || !egg || busy) return;
    const a = px(v.a.copy(egg.pos));
    el.querySelector(':scope > circle').setAttribute('cx', a[0]);
    el.querySelector(':scope > circle').setAttribute('cy', a[1]);
    let d = '';
    if (kind === 'stir') {
      for (let i = 0; i <= 30; i++) {
        const angle = 0.3 + i * 0.18;
        const [x, y] = px(v.b.set(BOWL[0] + 0.52 * Math.cos(angle), 0.54, BOWL[2] + 0.52 * Math.sin(angle)));
        d += (i ? 'L' : 'M') + x + ' ' + y;
      }
    } else if (kind === 'split') {
      d = `M${a[0]} ${a[1] + 30}v${Math.min(104, size.height * 0.13)}`;
    } else if (kind === 'egg') {
      const b = px(v.b.set(-0.15, POT_Y + SURFACE_Y + 0.12, 0.1));
      const top = Math.min(a[1], b[1]) - size.height * 0.13;
      d = `M${a[0]} ${a[1] - 46}Q${(a[0] + b[0]) / 2} ${top} ${b[0]} ${b[1]}`;
    }
    el.querySelector(':scope > path').setAttribute('d', d);
  });
  return null;
}

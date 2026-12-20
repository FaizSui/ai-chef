import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { GENTLE, mood } from './boil.js';
import { POT_Y, SURFACE_Y } from './dims.js';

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
    const r = THREE.MathUtils.lerp(c.now.r, Math.max(c.now.r, 6.9), above) * fit * creep;
    const [x, y, z] = c.now.at;
    camera.position.set(x + Math.sin(yaw) * Math.cos(lift) * r, y + Math.sin(lift) * r, z + Math.cos(yaw) * Math.cos(lift) * r);
    camera.lookAt(x, y, z);
    // slide the picture over to leave room for the instructions
    const w = size.width;
    const h = size.height;
    camera.setViewOffset(w, h, tall ? 0 : -w * c.now.side, h * c.now.up, w, h);
  });
  return null;
}

// How big the timing ring is on screen: a bit wider than the egg.
const edge = new THREE.Vector3();
function ringSize(camera, size, pos) {
  const x = edge.copy(pos).project(camera).x;
  return Math.abs(edge.copy(pos).setX(pos.x + 0.52).project(camera).x - x) * 0.5 * size.width;
}

const TURN = 300; // degrees the needle can travel
/** The timing ring around the egg. The needle is the real temperature of the middle. */
export function TimingRing({ game, svg }) {
  const v = useMemo(() => ({ p: new THREE.Vector3(), at: null }), []);
  useFrame(({ camera, size }) => {
    const el = svg.current;
    const e = game.eggs[game.focus];
    if (!el) return;
    const on = game.step === 'lift' && !game.moving && Boolean(e);
    el.classList.toggle('is-shown', on);
    if (!on) {
      v.at = null;
      return;
    }
    if (e.state === 'water' || !v.at) v.at = e.pos.clone(); // stays put when the egg leaves
    const { band, near } = game.target;
    const middle = (band[0] + band[1]) / 2; // always sits at the very top
    const from = middle - 36;
    const to = middle + 20;
    const angle = (f) => Math.max(0, Math.min(1, (f - from) / (to - from))) * TURN;
    const mid = e.state === 'water' ? e.egg.T[0] : e.liftF;
    const r = ringSize(camera, size, v.at);
    v.p.copy(v.at).project(camera);
    el.style.width = el.style.height = `${(r * 2.7).toFixed(1)}px`;
    el.style.transform = `translate(-50%, -50%) translate(${((v.p.x * 0.5 + 0.5) * size.width).toFixed(1)}px, ${((0.5 - v.p.y * 0.5) * size.height).toFixed(1)}px)`;
    const arc = (c, [low, high]) => {
      const a = angle(low);
      c.setAttribute('stroke-dasharray', `${(angle(high) - a).toFixed(2)} 360`);
      c.setAttribute('stroke-dashoffset', (-a).toFixed(2));
    };
    v.parts ??= { dial: el.querySelector('.sim-ring-dial'), trail: el.querySelector('.trail'), orange: el.querySelector('.orange'), green: el.querySelector('.green'), needle: el.querySelector('.needle') };
    const { dial, trail, orange, green, needle } = v.parts;
    // the drawing starts at 3 o'clock; turn it so green lands at 12
    dial.setAttribute('transform', `rotate(${(-90 - angle(middle)).toFixed(2)} 50 50)`);
    arc(orange, near);
    arc(green, band);
    trail.setAttribute('stroke-dasharray', `${angle(mid).toFixed(2)} 360`);
    needle.setAttribute('transform', `rotate(${angle(mid).toFixed(2)} 50 50)`);
    el.classList.toggle('is-pulled', e.state !== 'water');
    const within = ([low, high]) => mid >= low && mid <= high;
    el.dataset.zone = within(band) ? 'green' : within(near) ? 'orange' : 'out';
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
    const on = game.step === 'boil' && !game.moving;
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
    const busy = game.moving || (game.step === 'peel' && (game.peel?.touched || egg?.state !== 'plated')) || game.gesture || game.heatPointer !== null || game.autoHeat || game.eggs.some((e) => e.state === 'held' || e.path);
    el.classList.toggle('is-shown', Boolean(kind && egg && !busy));
    if (!kind || !egg || busy) return;
    const a = px(v.a.copy(egg.pos));
    el.querySelector(':scope > circle').setAttribute('cx', a[0]);
    el.querySelector(':scope > circle').setAttribute('cy', a[1]);
    let d = '';
    if (kind === 'lift') {
      const x = a[0] + ringSize(camera, size, egg.pos) * 1.27 + 26;
      d = `M${x} ${a[1] + 20}v-${Math.min(70, size.height * 0.09)}`;
    } else if (kind === 'split') {
      d = `M${a[0] + 32} ${a[1]}h${Math.min(104, size.width * 0.26)}`;
    } else if (kind === 'egg') {
      const b = px(v.b.set(-0.15, POT_Y + SURFACE_Y + 0.12, 0.1));
      const top = Math.min(a[1], b[1]) - size.height * 0.13;
      d = `M${a[0]} ${a[1] - 46}Q${(a[0] + b[0]) / 2} ${top} ${b[0]} ${b[1]}`;
    }
    el.querySelector(':scope > path').setAttribute('d', d);
  });
  return null;
}

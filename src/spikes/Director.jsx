import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { POT_Y, SURFACE_Y } from './dims.js';

// The camera operator. Each step has a shot; changing steps flies between them in
// one smooth arc that pulls back in the middle, the way a crane shot does.

const MOVE = 2.1; // seconds
const ease = (k) => k * k * k * (k * (k * 6 - 15) + 10);

export function Director({ game, shot: base, cut, onReady, onMove }) {
  const tall = useThree(({ size }) => size.width / size.height < 1.1);
  const shot = useMemo(() => ({ up: tall ? -0.02 : 0.015, ...base, ...(tall ? base.tall : null) }), [base, tall]);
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
    const fit = tall ? Math.min(1.68, size.height / size.width) * 0.94 : Math.max(1, Math.min(1.4, (1.65 * size.height) / size.width));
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
    const egg = kind === 'egg' ? game.eggs.find((e) => e.state === 'home') : game.eggs[game.focus];
    const busy = game.moving || game.eggs.some((e) => e.state === 'held' || e.path);
    el.classList.toggle('is-shown', Boolean(kind && egg && !busy));
    if (!kind || !egg || busy) return;
    const a = px(v.a.copy(egg.pos));
    el.querySelector(':scope > circle').setAttribute('cx', a[0]);
    el.querySelector(':scope > circle').setAttribute('cy', a[1]);
    let d = '';
    if (kind !== 'tap') {
      const b = kind === 'egg' ? px(v.b.set(-0.15, POT_Y + SURFACE_Y + 0.12, 0.1)) : px(v.b.set(1.55, 2.05, 0.1));
      const top = Math.min(a[1], b[1]) - size.height * (kind === 'egg' ? 0.13 : 0.05);
      d = `M${a[0]} ${a[1] - 46}Q${(a[0] + b[0]) / 2} ${top} ${b[0]} ${b[1]}`;
    }
    el.querySelector(':scope > path').setAttribute('d', d);
  });
  return null;
}

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { FLOOR_Y, POT_Y, SURFACE_Y } from './dims.js';
import { createWater, DEPTH, drawWater, stepWater } from './molecules.js';

export const LOOKING = ['heat', 'boiling', 'high', 'same', 'name']; // when the pot is cut open

// The front of the pot, cut away. You look straight at the water and see its
// molecules, driven by the same temperature and burner as the pot itself.
// The layout (one container, molecules inside, heat control right below) follows
// PhET's States of Matter simulations.
export function Cutaway({ game, el }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  const slow = useMemo(() => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.45 : 1), []);
  const water = useRef(null);
  useFrame(({ camera, size }, raw) => {
    const canvas = el.current;
    if (!canvas) return;
    const on = game.step === 'boil' && !game.moving && LOOKING.includes(game.lab);
    canvas.classList.toggle('is-shown', on);
    if (!on) return;
    water.current ??= createWater();
    const flame = Math.min(1, Math.max(0, game.heat));
    stepWater(water.current, { tempF: game.waterF, flame }, Math.min(raw, 0.05) * slow);

    const px = (x, y, z) => {
      v.set(x, y, z).project(camera);
      return [(v.x * 0.5 + 0.5) * size.width, (0.5 - v.y * 0.5) * size.height];
    };
    const top = px(0, POT_Y + SURFACE_Y - 0.03, 0.9);
    const floor = px(0, POT_Y + FLOOR_Y + 0.02, 0.9);
    const u = (floor[1] - top[1]) / DEPTH;
    const dots = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(size.width * dots);
    const h = Math.round(size.height * dots);
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(dots, 0, 0, dots, 0, 0);
    const room = size.width - top[0] - 14; // the names sit beside the pot if they fit there
    drawWater(ctx, water.current, { cx: top[0], top: top[1], u, flame, names: game.lab === 'heat' ? null : Math.min(1.32, room / u - 0.5) });
  });
  return null;
}

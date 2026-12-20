import { useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { POT_H, POT_Y, R_IN, STOVE_H, SURFACE_Y } from './dims.js';
import { SCALE } from './Eggs.jsx';
import { FLAME, ROOM_F, WATER_F } from './thermal.js';
import { ringCount, YOLK_FRACTION } from '../data/eggheat.js';

// The thermal camera's crosshair: works out what the pointer is on and reads
// its temperature. Inside an egg it reads the exact layer you point at.

// Same outline as the egg's cut face: 0 at the center, 1 at the shell.
function eggRing(x, y) {
  let f = Math.max(Math.hypot(x / 0.76, y), 1e-3);
  for (let i = 0; i < 3; i++) f = Math.max(Math.hypot(x / (0.76 * (1 - 0.14 * Math.max(-1, Math.min(1, y / f)))), y), 1e-3);
  return f;
}

export function Probe({ game, label }) {
  const v = useMemo(() => ({ ray: new THREE.Raycaster(), o: new THREE.Vector3(), d: new THREE.Vector3(), inv: new THREE.Matrix4(), sphere: new THREE.Sphere(), p: new THREE.Vector3() }), []);

  const read = (pointer, camera) => {
    v.ray.setFromCamera(pointer, camera);
    const { origin, direction } = v.ray.ray;

    for (const e of game.eggs) {
      if (!e.group) continue;
      const sliced = e.state === 'open' || e.state === 'water';
      if (sliced) {
        v.inv.copy(e.group.matrixWorld).invert();
        v.o.copy(origin).applyMatrix4(v.inv);
        v.d.copy(direction).transformDirection(v.inv);
        const k = -v.o.z / v.d.z;
        for (const shift of e.state === 'open' ? [-0.26, 0.26] : [0]) {
          const f = eggRing((v.o.x + v.d.x * k - shift) / SCALE, (v.o.y + v.d.y * k) / SCALE);
          if (f < 1) {
            const at = f * ringCount;
            const i = Math.min(ringCount - 1, Math.floor(at));
            const temp = e.egg.T[i] + (e.egg.T[i + 1] - e.egg.T[i]) * (at - i);
            return [f < 0.12 ? 'Middle of the yolk' : f < YOLK_FRACTION ? 'Yolk' : f < 0.95 ? 'Egg white' : 'Shell', temp];
          }
        }
      } else if (v.ray.ray.intersectSphere(v.sphere.set(e.pos, 0.28), v.p)) return [e.state === 'home' ? 'Egg from the fridge' : 'Shell', e.egg.T[ringCount]];
    }

    // the pot and burner, as simple cylinders around the center
    const lit = FLAME.heat.value > 0.05;
    const wall = (radius, y0, y1) => {
      const a = direction.x ** 2 + direction.z ** 2;
      const b = origin.x * direction.x + origin.z * direction.z;
      const c = origin.x ** 2 + origin.z ** 2 - radius ** 2;
      const disc = b * b - a * c;
      if (disc < 0) return false;
      const y = origin.y + (direction.y * (-b - Math.sqrt(disc))) / a;
      return y > y0 && y < y1 ? y : false;
    };
    const disk = (y, radius) => {
      const k = (y - origin.y) / direction.y;
      const r = Math.hypot(origin.x + direction.x * k, origin.z + direction.z * k);
      return k > 0 && r < radius ? r + 1e-6 : false;
    };
    const rim = POT_Y + POT_H;
    if (disk(POT_Y + SURFACE_Y, R_IN - 0.02) && disk(rim, R_IN)) return ['Water', WATER_F.value];
    if (wall(R_IN + 0.14, rim - 0.13, rim + 0.05)) return ['Pot rim', WATER_F.value * 0.87];
    if (wall(R_IN + 0.14, POT_Y + 0.14, rim)) return ['Water', WATER_F.value];
    if (wall(R_IN + 0.12, POT_Y, POT_Y + 0.14)) return ['Bottom of the pot', lit ? WATER_F.value + 118 * FLAME.heat.value : WATER_F.value];
    if (lit && wall(0.92, STOVE_H + 0.14, POT_Y)) return ['Gas flame', Infinity];
    const r = disk(STOVE_H + 0.1, 1.06);
    if (r) return ['Burner', lit ? THREE.MathUtils.lerp(430, 105, THREE.MathUtils.smoothstep(r, 0.5, 1.2)) : 75];
    if (wall(1.34, 0, STOVE_H)) return ['Stove', lit ? 85 : 74];
    return ['Room', ROOM_F];
  };

  useFrame(({ camera, pointer }) => {
    const el = label.current;
    if (!el) return;
    const on = game.look > 0.6 && game.pointer.over && !['lift', 'peel', 'open'].includes(game.step) && game.heatPointer === null && !game.gesture;
    el.classList.toggle('is-shown', on);
    if (!on) return;
    const [what, temp] = read(pointer, camera);
    el.classList.toggle('is-left', pointer.x > 0.1); // keep the label off the monitor
    el.style.transform = `translate(${game.pointer.x}px, ${game.pointer.y}px)`;
    el.querySelector('b').textContent = temp === Infinity ? 'Over 2,000°F' : `${Math.round(temp)}°F`;
    el.querySelector('span').textContent = what;
  });
  return null;
}

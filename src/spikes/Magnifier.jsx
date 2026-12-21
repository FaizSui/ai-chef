import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { POT_Y, WATER_Y } from './dims.js';
import { createWater, drawWater, stepWater } from './molecules.js';

// The magnifying glass held over the pot. It runs off the same water temperature
// and burner as the pot, so turning the knob changes what the molecules do.
export function MagnifierView({ game, el }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  const slow = useMemo(() => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.45 : 1), []);
  const water = useRef(null);
  useFrame(({ camera, size }, raw) => {
    const box = el.current;
    if (!box) return;
    const on = game.step === 'boil' && !game.moving;
    box.classList.toggle('is-shown', on);
    if (!on) return;
    water.current ??= createWater();
    const flame = Math.min(1, Math.max(0, game.heat));
    stepWater(water.current, { tempF: game.waterF, flame }, Math.min(raw, 0.05) * slow);

    const px = (x, y, z) => {
      v.set(x, y, z).project(camera);
      return [(v.x * 0.5 + 0.5) * size.width, (0.5 - v.y * 0.5) * size.height];
    };
    const phone = size.width <= 820 || size.width / size.height < 1.1;
    const S = phone ? Math.min(168, size.width * 0.42) : Math.min(290, Math.max(190, Math.min(size.width * 0.21, size.height * 0.36)));
    const spot = px(phone ? 0.3 : 0.35, POT_Y + WATER_Y.value, 0.15);
    const rim = px(1.05, POT_Y + 0.95, 0);
    const c = phone
      ? [size.width - S / 2 - 16, Math.max(S / 2 + 78, rim[1] - S * 0.62)]
      : [Math.min(size.width - S / 2 - 34, rim[0] + S * 0.72), Math.max(S / 2 + 120, rim[1] - S * 0.02)];

    const lens = box.querySelector('.lens-glass');
    lens.style.width = lens.style.height = `${S}px`;
    lens.style.transform = `translate(${(c[0] - S / 2).toFixed(1)}px, ${(c[1] - S / 2).toFixed(1)}px)`;
    // lines from the small spot on the water to the big round view of it
    const small = S * 0.06;
    const a = Math.atan2(c[1] - spot[1], c[0] - spot[0]);
    const spread = Math.acos(Math.max(-1, Math.min(1, (small - S / 2) / Math.hypot(c[0] - spot[0], c[1] - spot[1]))));
    const [ring, ...lines] = box.querySelectorAll('circle, line');
    ring.setAttribute('cx', spot[0]);
    ring.setAttribute('cy', spot[1]);
    ring.setAttribute('r', small);
    lines.forEach((line, i) => {
      const t = a + (i ? -1 : 1) * spread;
      line.setAttribute('x1', spot[0] + Math.cos(t) * small);
      line.setAttribute('y1', spot[1] + Math.sin(t) * small);
      line.setAttribute('x2', c[0] + Math.cos(t) * (S / 2));
      line.setAttribute('y2', c[1] + Math.sin(t) * (S / 2));
    });

    const canvas = box.querySelector('canvas');
    const dots = Math.round(S * Math.min(2, window.devicePixelRatio || 1));
    if (canvas.width !== dots) canvas.width = canvas.height = dots;
    drawWater(canvas.getContext('2d'), water.current, { size: dots, flame, labels: game.lab === 'test' || game.lab === 'found' });
  });
  return null;
}

export function Magnifier({ el }) {
  return (
    <div className="lens" ref={el} role="img" aria-label="Water molecules, up close. They move faster as the water warms. Once it boils, some break away and fill bubbles.">
      <svg aria-hidden="true"><circle /><line /><line /></svg>
      <div className="lens-glass">
        <i />
        <canvas />
        <p>Water molecules, up close</p>
      </div>
    </div>
  );
}

import { useEffect, useRef } from 'react';
import { GAS_LITERS_PER_TSP_SODA, VINEGAR_TBSP_PER_TSP_SODA, SODA, VINEGAR, reactedSoda } from '../data/fizz.js';

const INK = '#1A2230';
const ALBUMEN = '#FBFBF8';
const LIQUID = 'rgba(122, 150, 186, 0.22)';
const LIQUID_TOP = 'rgba(122, 150, 186, 0.55)';

const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Fixed "random" foam texture so it doesn't shimmer between frames.
function makeDots(n) {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: n }, () => ({ x: rand(), y: rand(), r: 2 + rand() * 7 }));
}
const DOTS = makeDots(220);

/**
 * A glass of baking soda, seen from the side. When `pourKey` changes to a number,
 * vinegar pours in and the reaction runs: bubbles rise, foam grows (and can spill
 * over the rim), the powder shrinks, and the readouts count up live.
 */
export default function FizzGlass({ soda, vinegar, pourKey, onSettled }) {
  const canvasRef = useRef(null);
  const gasRef = useRef(null);
  const sodaLeftRef = useRef(null);
  const vinegarLeftRef = useRef(null);
  const settledRef = useRef(onSettled);
  settledRef.current = onSettled;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const poured = pourKey != null;
    const reacted = reactedSoda(soda, vinegar);
    const start = performance.now();
    const bubbles = [];
    let W = 0;
    let H = 0;
    let raf = 0;
    let last = start;
    let settled = false;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = rect.width;
      H = rect.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    // Reaction state t seconds after pouring.
    const stateAt = (t) => {
      if (!poured) return { pour: 0, p: 0, rate: 0, foam: 0 };
      if (reduce) return { pour: 1, p: 1, rate: 0, foam: 0.4 };
      const pour = clamp01(t / 0.7);
      const rt = Math.max(0, t - 0.35); // reaction starts as the vinegar lands
      const p = 1 - Math.exp(-rt * 1.6); // fast at first, then slows: soda reacts quickly
      const rate = rt > 0 ? 1.6 * Math.exp(-rt * 1.6) : 0;
      const rise = 1 - Math.exp(-rt * 2.4);
      const collapse = 0.4 + 0.6 * Math.exp(-Math.max(0, rt - 1.6) / 3); // foam slowly settles
      return { pour, p, rate, foam: rise * collapse };
    };

    const geometry = () => {
      const gw = Math.min(W * 0.62, H * 0.5);
      const x0 = W / 2 - gw / 2;
      const x1 = W / 2 + gw / 2;
      const top = H * 0.2;
      const bottom = H * 0.95;
      return { x0, x1, top, bottom, gw, gh: bottom - top, r: Math.min(26, gw * 0.12) };
    };

    const glassPath = (g, close) => {
      const path = new Path2D();
      path.moveTo(g.x0, g.top);
      path.lineTo(g.x0, g.bottom - g.r);
      path.quadraticCurveTo(g.x0, g.bottom, g.x0 + g.r, g.bottom);
      path.lineTo(g.x1 - g.r, g.bottom);
      path.quadraticCurveTo(g.x1, g.bottom, g.x1, g.bottom - g.r);
      path.lineTo(g.x1, g.top);
      if (close) path.closePath();
      return path;
    };

    const draw = (s, dt) => {
      ctx.clearRect(0, 0, W, H);
      const g = geometry();
      const inside = glassPath(g, true);

      const sodaLeft = soda - reacted * s.p;
      const liquidH = s.pour * (vinegar / VINEGAR.max) * g.gh * 0.5;
      const liquidTop = g.bottom - liquidH;
      const foamH = s.foam * (reacted / SODA.max) * g.gh * 1.05;
      // Foam can rise above the rim, but stays inside the canvas.
      const foamTop = Math.max(g.top * 0.3, liquidTop - foamH);

      // glass back
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fill(inside);

      ctx.save();
      ctx.clip(inside);

      // baking soda heap
      if (sodaLeft > 0.001) {
        const heapH = 6 + (sodaLeft / SODA.max) * g.gh * 0.16;
        const heapW = g.gw * (0.55 + 0.4 * (sodaLeft / SODA.max));
        const cx = W / 2;
        ctx.beginPath();
        ctx.moveTo(cx - heapW / 2, g.bottom);
        ctx.bezierCurveTo(cx - heapW / 4, g.bottom - heapH * 1.3, cx + heapW / 4, g.bottom - heapH * 1.3, cx + heapW / 2, g.bottom);
        ctx.closePath();
        ctx.fillStyle = ALBUMEN;
        ctx.fill();
        ctx.strokeStyle = 'rgba(26,34,48,0.4)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // powder grains
        ctx.fillStyle = 'rgba(26,34,48,0.18)';
        for (let i = 0; i < 26; i++) {
          const d = DOTS[i];
          const gx = cx + (d.x - 0.5) * heapW * 0.7;
          const gy = g.bottom - d.y * heapH * 0.9 - 2;
          ctx.fillRect(gx, gy, 1.6, 1.6);
        }
      }

      // vinegar
      if (liquidH > 0.5) {
        ctx.fillStyle = LIQUID;
        ctx.fillRect(g.x0, liquidTop, g.gw, liquidH);
        ctx.fillStyle = LIQUID_TOP;
        ctx.fillRect(g.x0, liquidTop, g.gw, 2);
      }

      // rising bubbles, spawned in proportion to how fast the reaction is going
      if (!reduce && liquidH > 4 && reacted > 0) {
        const spawn = s.rate * reacted * 70 * dt;
        for (let i = 0; i < Math.floor(spawn) + (Math.random() < spawn % 1 ? 1 : 0); i++) {
          bubbles.push({
            x: g.x0 + 10 + Math.random() * (g.gw - 20),
            y: g.bottom - 6 - Math.random() * 10,
            r: 1.5 + Math.random() * 3.5,
            v: 60 + Math.random() * 90,
          });
        }
      }
      ctx.strokeStyle = 'rgba(26,34,48,0.35)';
      ctx.lineWidth = 1.2;
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y -= b.v * dt;
        b.x += Math.sin(b.y / 9) * 0.3;
        if (b.y < liquidTop + b.r) {
          bubbles.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // foam (allowed to rise above the rim)
      if (foamH > 1) {
        const left = g.x0 + 1.5;
        const right = g.x1 - 1.5;
        const overflow = Math.max(0, g.top - foamTop);
        const dome = Math.min(overflow, g.top * 0.5);
        const bumps = 12;
        ctx.save();
        const foam = new Path2D();
        foam.moveTo(left, liquidTop);
        foam.lineTo(left, Math.max(foamTop, g.top));
        if (overflow > 0) {
          // spill: foam bulges out over the rim and runs down the outside
          const spill = Math.min(overflow, g.gh * 0.5);
          foam.lineTo(left, g.top);
          foam.bezierCurveTo(left - 34, g.top - 6, left - 30, g.top + spill * 0.7, left - 14, g.top + spill);
          foam.bezierCurveTo(left - 4, g.top + spill * 0.9, left - 2, g.top + 10, left, g.top - dome * 0.6);
        }
        // Bumpy top. Above the rim it domes up like a muffin top.
        for (let i = 0; i <= bumps; i++) {
          const x = left + ((right - left) * i) / bumps;
          const arch = (1 - Math.sin((Math.PI * i) / bumps)) * dome;
          const y = foamTop + arch + (i % 2 ? 4 : -5) - Math.sin(i * 1.7) * 3;
          foam.lineTo(x, y);
        }
        if (overflow > 0) {
          const spill = Math.min(overflow * 0.8, g.gh * 0.4);
          foam.lineTo(right, g.top - dome * 0.6);
          foam.bezierCurveTo(right + 2, g.top + 10, right + 4, g.top + spill * 0.9, right + 14, g.top + spill);
          foam.bezierCurveTo(right + 30, g.top + spill * 0.7, right + 34, g.top - 6, right, g.top);
        }
        foam.lineTo(right, liquidTop);
        foam.closePath();
        ctx.fillStyle = ALBUMEN;
        ctx.fill(foam);
        ctx.clip(foam);
        ctx.strokeStyle = 'rgba(26,34,48,0.13)';
        ctx.lineWidth = 1;
        const spanTop = foamTop - 10;
        const span = liquidTop - spanTop + 40;
        for (const d of DOTS) {
          ctx.beginPath();
          ctx.arc(g.x0 - 30 + d.x * (g.gw + 60), spanTop + d.y * span, d.r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // glass outline and shine
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.stroke(glassPath(g, false));
      ctx.beginPath();
      ctx.moveTo(g.x0 - 6, g.top);
      ctx.lineTo(g.x0, g.top);
      ctx.moveTo(g.x1, g.top);
      ctx.lineTo(g.x1 + 6, g.top);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(g.x0 + 12, g.top + 24);
      ctx.lineTo(g.x0 + 12, g.bottom - g.r - 20);
      ctx.stroke();
      ctx.lineCap = 'butt';

      // live readouts
      gasRef.current.textContent = (reacted * s.p * GAS_LITERS_PER_TSP_SODA).toFixed(1);
      sodaLeftRef.current.textContent = Math.max(0, sodaLeft).toFixed(1);
      vinegarLeftRef.current.textContent = poured
        ? Math.max(0, vinegar - reacted * VINEGAR_TBSP_PER_TSP_SODA * s.p).toFixed(1)
        : vinegar.toFixed(1);
    };

    const frame = (now) => {
      const t = (now - start) / 1000;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      draw(stateAt(t), dt);
      if (poured && !settled && (reduce || t > 2.8)) {
        settled = true;
        settledRef.current?.();
      }
      if (poured && !reduce && (t < 9 || bubbles.length)) raf = requestAnimationFrame(frame);
    };

    resize();
    frame(start);
    const ro = new ResizeObserver(() => {
      resize();
      draw(stateAt((performance.now() - start) / 1000), 0);
    });
    ro.observe(canvas);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [soda, vinegar, pourKey]);

  return (
    <div className="fizz-stage">
      <canvas ref={canvasRef} className="fizz-canvas" role="img" aria-label="A glass with baking soda in it. Vinegar is poured in and the mixture fizzes." />
      <dl className="fizz-readouts">
        <div>
          <dt>Gas made</dt>
          <dd>
            <span ref={gasRef}>0.0</span> L
          </dd>
        </div>
        <div>
          <dt>Baking soda left</dt>
          <dd>
            <span ref={sodaLeftRef}>0.0</span> tsp
          </dd>
        </div>
        <div>
          <dt>Vinegar left</dt>
          <dd>
            <span ref={vinegarLeftRef}>0.0</span> tbsp
          </dd>
        </div>
      </dl>
    </div>
  );
}

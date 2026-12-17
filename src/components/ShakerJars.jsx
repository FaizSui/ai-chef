import { useEffect, useRef } from 'react';
import { jarProps, afterShake, settle, jarTime, WATCH_SECONDS, LAB_SECONDS, formatClock } from '../data/shaker.js';

const INK = '#1A2230';
const VINEGAR = 'rgba(150, 172, 200, 0.26)';
const VINEGAR_MUSTARD = 'rgba(214, 184, 84, 0.3)';
const OIL = 'rgba(214, 176, 44, 0.5)';
const CLOUD_PLAIN = 'rgba(232, 212, 140, 0.72)';
const CLOUD_MUSTARD = 'rgba(238, 206, 104, 0.95)';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const frac = (v) => v - Math.floor(v);

function makeDrops(n) {
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: n }, () => ({ x: rand(), y: rand(), v: 0.6 + rand() * 0.8, p: rand() * 6.28 }));
}
const DROPS = makeDrops(160);

/**
 * Two jars of oil and vinegar side by side: a plain one and "your jar".
 * phase 'ready' shows two layers, 'shaking' wobbles the jars and mixes them,
 * 'watching' lets them come apart over 10 minutes of sped-up jar time.
 */
export default function ShakerJars({ mine, phase, shakeStart, hold, onSettled }) {
  const canvasRef = useRef(null);
  const clockLabelRef = useRef(null);
  const clockRef = useRef(null);
  const plainRef = useRef(null);
  const yoursRef = useRef(null);
  const settledRef = useRef(onSettled);
  settledRef.current = onSettled;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const jars = [
      { props: jarProps({}), mustard: false, honey: false },
      { props: jarProps(mine), mustard: mine.mustard, honey: mine.honey },
    ];
    const begin = performance.now();
    let W = 0;
    let H = 0;
    let raf = 0;
    let settled = false;
    let lastT = 0;

    if (phase === 'watching') {
      for (const j of jars) j.state = afterShake(hold, j.props);
    } else {
      for (const j of jars) j.state = { apart: 1, size: 1 };
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = rect.width;
      H = rect.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const geometry = (i) => {
      const jw = Math.min(W * 0.36, H * 0.44);
      const cx = W * (i === 0 ? 0.27 : 0.73);
      const top = H * 0.12;
      const bottom = H * 0.97;
      const neck = jw * 0.08;
      const neckH = (bottom - top) * 0.07;
      return { cx, x0: cx - jw / 2, x1: cx + jw / 2, jw, top, bottom, neck, neckH, r: jw * 0.16 };
    };

    const jarPath = (g) => {
      const p = new Path2D();
      const { x0, x1, top, bottom, neck, neckH, r } = g;
      p.moveTo(x0 + neck, top);
      p.lineTo(x0 + neck, top + neckH);
      p.quadraticCurveTo(x0, top + neckH, x0, top + neckH + r * 0.7);
      p.lineTo(x0, bottom - r);
      p.quadraticCurveTo(x0, bottom, x0 + r, bottom);
      p.lineTo(x1 - r, bottom);
      p.quadraticCurveTo(x1, bottom, x1, bottom - r);
      p.lineTo(x1, top + neckH + r * 0.7);
      p.quadraticCurveTo(x1, top + neckH, x1 - neck, top + neckH);
      p.lineTo(x1 - neck, top);
      p.closePath();
      return p;
    };

    const drawJar = (i, now) => {
      const j = jars[i];
      const g = geometry(i);
      const t = (now - begin) / 1000;
      const shaking = phase === 'shaking';
      ctx.save();
      if (shaking && !reduce) {
        const k = Math.min(1, t * 4); // ease into the shake
        ctx.translate(g.cx + Math.sin(t * 31 + i) * 5 * k, g.bottom);
        ctx.rotate(Math.sin(t * 27 + i * 1.3) * 0.09 * k);
        ctx.translate(-g.cx, -g.bottom);
      }
      const inside = jarPath(g);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fill(inside);

      ctx.save();
      ctx.clip(inside);
      const { apart, size } = j.state;
      const liquidTop = g.top + (g.bottom - g.top) * 0.24;
      const L = g.bottom - liquidTop;
      const oilH = L * 0.55;
      const vinH = L - oilH;
      const cloudTop = liquidTop + apart * oilH;
      const cloudBottom = g.bottom - apart * vinH;
      const mixedOnce = phase !== 'ready';

      // vinegar layer (picks up mustard color once it's been shaken in)
      ctx.fillStyle = j.mustard && mixedOnce ? VINEGAR_MUSTARD : VINEGAR;
      ctx.fillRect(g.x0, cloudBottom, g.jw, g.bottom - cloudBottom);
      // oil layer
      ctx.fillStyle = OIL;
      ctx.fillRect(g.x0, liquidTop, g.jw, cloudTop - liquidTop);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(g.x0, liquidTop, g.jw, 2);

      // the cloudy, mixed part in between
      const bandH = cloudBottom - cloudTop;
      if (bandH > 0.5) {
        ctx.fillStyle = j.mustard ? CLOUD_MUSTARD : CLOUD_PLAIN;
        ctx.fillRect(g.x0, cloudTop, g.jw, bandH);
        const pr = 1.3 + size * 11;
        const n = Math.min(DROPS.length, Math.floor((bandH * g.jw) / (pr * pr * 12)));
        const speed = shaking ? 0 : 0.04 + 0.9 * size * size;
        for (let d = 0; d < n; d++) {
          const dp = DROPS[d];
          const x = g.x0 + pr + dp.x * (g.jw - pr * 2);
          const y = shaking
            ? cloudTop + dp.y * bandH + (reduce ? 0 : Math.sin(t * 22 + dp.p) * 4)
            : cloudBottom - frac(dp.y + (reduce ? 0 : t * speed * dp.v)) * bandH;
          ctx.beginPath();
          ctx.arc(x, y, pr, 0, Math.PI * 2);
          if (pr > 3) {
            ctx.fillStyle = 'rgba(214, 176, 44, 0.35)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(26,34,48,0.22)';
            ctx.lineWidth = 1;
            ctx.stroke();
          } else {
            ctx.fillStyle = 'rgba(255,255,255,0.55)';
            ctx.fill();
          }
        }
      }

      // before shaking: honey sinks to the bottom, mustard sits on it
      if (!mixedOnce) {
        if (j.honey) {
          ctx.fillStyle = 'rgba(196, 128, 24, 0.75)';
          ctx.fillRect(g.x0, g.bottom - L * 0.05, g.jw, L * 0.05);
        }
        if (j.mustard) {
          const base = g.bottom - (j.honey ? L * 0.05 : 0);
          ctx.beginPath();
          ctx.ellipse(g.cx + g.jw * 0.08, base, g.jw * 0.2, L * 0.06, 0, Math.PI, 0);
          ctx.fillStyle = '#D9A21B';
          ctx.fill();
          ctx.strokeStyle = 'rgba(26,34,48,0.35)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
      ctx.restore();

      // outline, shine, lid
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.stroke(inside);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(g.x0 + 12, g.top + g.neckH + g.r);
      ctx.lineTo(g.x0 + 12, g.bottom - g.r - 16);
      ctx.stroke();
      ctx.lineCap = 'butt';
      const lidH = (g.bottom - g.top) * 0.075;
      const lidW = g.jw - g.neck * 2 + 10;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.roundRect(g.cx - lidW / 2, g.top - lidH + 2, lidW, lidH, 5);
      ctx.fill();
      ctx.restore();
    };

    const draw = (now) => {
      ctx.clearRect(0, 0, W, H);
      drawJar(0, now);
      drawJar(1, now);
    };

    const readouts = (label, clock) => {
      clockLabelRef.current.textContent = label;
      clockRef.current.textContent = clock;
      plainRef.current.textContent = Math.round((1 - jars[0].state.apart) * 100);
      yoursRef.current.textContent = Math.round((1 - jars[1].state.apart) * 100);
    };

    const frame = (now) => {
      const t = (now - begin) / 1000;
      if (phase === 'shaking') {
        const h = Math.max(0, (now - shakeStart) / 1000);
        for (const j of jars) j.state = afterShake(h, j.props);
        readouts('Shaking for', `${h.toFixed(1)} s`);
      } else if (phase === 'watching') {
        const T = reduce ? LAB_SECONDS : jarTime(t);
        for (const j of jars) j.state = settle(j.state, T - lastT, j.props);
        lastT = T;
        readouts('Time after shaking', formatClock(T));
        if (!settled && (reduce || t >= WATCH_SECONDS)) {
          settled = true;
          settledRef.current?.();
        }
      } else {
        readouts('Time after shaking', '0:00');
      }
      draw(now);
      const moving = phase === 'shaking' || (phase === 'watching' && !reduce && t < WATCH_SECONDS + 4);
      if (moving) raf = requestAnimationFrame(frame);
    };

    resize();
    frame(performance.now());
    const ro = new ResizeObserver(() => {
      resize();
      draw(performance.now());
    });
    ro.observe(canvas);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [mine.mustard, mine.honey, phase, shakeStart, hold]);

  const yourLabel = mine.mustard && mine.honey
    ? 'Oil, vinegar, mustard and honey'
    : mine.mustard
      ? 'Oil, vinegar and mustard'
      : mine.honey
        ? 'Oil, vinegar and honey'
        : 'Oil and vinegar';

  return (
    <div className="lab-stage">
      <canvas
        ref={canvasRef}
        className="lab-canvas"
        role="img"
        aria-label={`Two jars. The plain jar has oil and vinegar. Your jar has: ${yourLabel.toLowerCase()}.`}
      />
      <div className="jar-labels" aria-hidden="true">
        <p>
          <strong>Plain jar</strong>
          <span>Oil and vinegar</span>
        </p>
        <p>
          <strong>Your jar</strong>
          <span>{yourLabel}</span>
        </p>
      </div>
      <dl className="lab-readouts">
        <div>
          <dt ref={clockLabelRef}>Time after shaking</dt>
          <dd ref={clockRef}>0:00</dd>
        </div>
        <div>
          <dt>Plain jar mixed</dt>
          <dd>
            <span ref={plainRef}>0</span>%
          </dd>
        </div>
        <div>
          <dt>Your jar mixed</dt>
          <dd>
            <span ref={yoursRef}>0</span>%
          </dd>
        </div>
      </dl>
    </div>
  );
}

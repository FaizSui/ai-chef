import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { linkTo, pageHref } from '../lib/route.js';
import { scrollToElement } from '../lib/useLenis.js';
import { awardYolk } from '../lib/yolks.js';
import { recipes } from '../data/recipes.js';
import { Yolk } from './Yolk.jsx';
import {
  HEATS, predictions, createButter, cook, stage, STAGE_TEXT, judge, explain, formatClock, GOAL, MAX_SECONDS,
} from '../data/butter.js';

gsap.registerPlugin(useGSAP);

const RECIPE = recipes.find((r) => r.lab === 'butter');
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const BUTTER_COLORS = [
  [0, [252, 226, 128]],
  [0.3, [236, 186, 72]],
  [0.65, [176, 108, 34]],
  [1, [62, 40, 26]],
];
function butterColor(b) {
  for (let i = 1; i < BUTTER_COLORS.length; i++) {
    const [t1, c1] = BUTTER_COLORS[i];
    const [t0, c0] = BUTTER_COLORS[i - 1];
    if (b <= t1) return mix(c0, c1, clamp01((b - t0) / (t1 - t0)));
  }
  return BUTTER_COLORS[BUTTER_COLORS.length - 1][1];
}
const rgb = (c, a = 1) => `rgba(${c[0] | 0}, ${c[1] | 0}, ${c[2] | 0}, ${a})`;
const GRAPH_MAX_F = 340;
const GRAPH_MIN_F = 40;

export default function ButterLab() {
  const [heatId, setHeatId] = useState('medium');
  const [guess, setGuess] = useState(null);
  const [phase, setPhase] = useState('ready'); // ready → cooking → cooling → done
  const [result, setResult] = useState(null);
  const canvasRef = useRef(null);
  const simRef = useRef(createButter());
  const historyRef = useRef([]);
  const clockRef = useRef(null);
  const tempRef = useRef(null);
  const stageRef = useRef(null);
  const resultRef = useRef(null);

  useEffect(() => {
    if (phase === 'ready') {
      simRef.current = createButter();
      historyRef.current = [];
    }
  }, [phase]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0;
    let H = 0;
    let raf = 0;
    let last = performance.now();
    let coolTime = 0;
    let ended = false;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = rect.width;
      H = rect.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    // Fixed speckle positions so the pan doesn't shimmer.
    let seed = 5;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const SPOTS = Array.from({ length: 140 }, () => ({ a: rand() * Math.PI * 2, r: Math.sqrt(rand()), s: rand() }));

    const draw = (now) => {
      const s = simRef.current;
      const st = stage(s);
      const t = now / 1000;
      ctx.clearRect(0, 0, W, H);

      // pan, seen from above
      const graphH = Math.min(150, H * 0.28);
      const R = Math.min(W * 0.36, (H - graphH) * 0.42);
      const cx = W * 0.42;
      const cy = (H - graphH) / 2 + 4;
      ctx.fillStyle = '#141A23';
      ctx.beginPath();
      ctx.roundRect(cx + R * 0.9, cy - 12, Math.min(R * 0.9, W - cx - R * 0.9 - 4), 24, 12);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fillStyle = '#10151D';
      ctx.fill();
      const pan = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R * 0.94);
      pan.addColorStop(0, '#2B3544');
      pan.addColorStop(1, '#161C25');
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.93, 0, Math.PI * 2);
      ctx.fillStyle = pan;
      ctx.fill();

      const melt = clamp01((s.T - 40) / 55);
      const color = butterColor(s.brown);
      if (melt < 1) {
        // pats of butter shrinking as they melt
        const side = R * 0.32 * (1 - melt * 0.7);
        ctx.fillStyle = rgb([250, 232, 150]);
        [[-0.25, -0.15], [0.2, -0.2], [0, 0.22]].forEach(([dx, dy]) => {
          ctx.beginPath();
          ctx.roundRect(cx + dx * R - side / 2, cy + dy * R - side / 2, side, side, 6);
          ctx.fill();
        });
      }
      if (melt > 0) {
        const poolR = R * (0.3 + 0.58 * melt);
        ctx.beginPath();
        ctx.arc(cx, cy, poolR, 0, Math.PI * 2);
        ctx.fillStyle = rgb(color, 0.92);
        ctx.fill();

        // browned milk solids: specks on the bottom
        const specks = Math.floor(clamp01(s.brown / 0.8) * SPOTS.length);
        ctx.fillStyle = rgb(mix([150, 92, 30], [30, 20, 14], clamp01((s.brown - 0.6) / 0.5)), 0.85);
        for (let i = 0; i < specks; i++) {
          const p = SPOTS[i];
          ctx.beginPath();
          ctx.arc(cx + Math.cos(p.a) * p.r * poolR * 0.9, cy + Math.sin(p.a) * p.r * poolR * 0.9, 1.2 + p.s * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // foam while the water boils off
        if (st === 'sizzling') {
          const foam = 0.4 + 0.6 * s.water;
          ctx.strokeStyle = 'rgba(255,255,255,0.75)';
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.lineWidth = 1;
          for (let i = 0; i < SPOTS.length * foam; i++) {
            const p = SPOTS[i];
            const jitter = reduce ? 0 : Math.sin(t * 9 + i) * 2;
            const x = cx + Math.cos(p.a) * p.r * poolR * 0.95 + jitter;
            const y = cy + Math.sin(p.a) * p.r * poolR * 0.95;
            ctx.beginPath();
            ctx.arc(x, y, 2 + p.s * 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          // spatter
          if (!reduce) {
            ctx.fillStyle = 'rgba(255,255,255,0.8)';
            for (let i = 0; i < 10; i++) {
              const a = (i * 2.4 + t * 3) % (Math.PI * 2);
              const d = poolR + ((t * 60 + i * 13) % 26);
              ctx.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2, 2);
            }
          }
        }
        if (st === 'burnt' && !reduce) {
          ctx.fillStyle = 'rgba(120,120,120,0.18)';
          for (let i = 0; i < 6; i++) {
            ctx.beginPath();
            ctx.arc(cx + Math.sin(t + i) * R * 0.4, cy - R * 0.2 - ((t * 30 + i * 20) % (R * 0.8)), R * 0.18, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // temperature graph
      const gx0 = 44;
      const gx1 = W - 8;
      const gy1 = H - 22;
      const gy0 = H - graphH;
      const y = (f) => gy1 - ((f - GRAPH_MIN_F) / (GRAPH_MAX_F - GRAPH_MIN_F)) * (gy1 - gy0);
      const hist = historyRef.current;
      const span = Math.max(480, hist.length ? hist[hist.length - 1][0] : 0);
      const x = (sec) => gx0 + (sec / span) * (gx1 - gx0);
      ctx.strokeStyle = 'rgba(26,34,48,0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx0, gy0);
      ctx.lineTo(gx0, gy1);
      ctx.lineTo(gx1, gy1);
      ctx.stroke();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(gx0, y(212));
      ctx.lineTo(gx1, y(212));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#5B6470';
      ctx.font = '12px "Bricolage Grotesque Variable", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('212°F', gx0 - 6, y(212) + 4);
      ctx.fillText('40°F', gx0 - 6, gy1 + 4);
      ctx.textAlign = 'left';
      ctx.fillText('Water boils at 212°F', gx0 + 6, y(212) - 6);
      ctx.textAlign = 'right';
      ctx.fillText('Time →', gx1, H - 4);
      ctx.textAlign = 'left';
      if (hist.length > 1) {
        ctx.strokeStyle = '#1A2230';
        ctx.lineWidth = 2.5;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        hist.forEach(([sec, f], i) => (i ? ctx.lineTo(x(sec), y(Math.min(GRAPH_MAX_F, f))) : ctx.moveTo(x(sec), y(f))));
        ctx.stroke();
      }

      clockRef.current.textContent = formatClock(s.time);
      tempRef.current.textContent = Math.round(s.T);
      stageRef.current.textContent = phase === 'ready' ? 'Cold' : STAGE_TEXT[st];
    };

    let simTime = 0;
    const frame = (now) => {
      const dt = Math.min(0.25, (now - last) / 1000); // a slow frame shouldn’t slow the clock
      last = now;
      const s = simRef.current;
      if (phase === 'cooking' || phase === 'cooling') {
        // Fast while the water boils off, slow motion once browning can start.
        const speed = s.water > 0 ? 25 : 10;
        const step = dt * speed;
        cook(s, step, heatId);
        simTime += step;
        historyRef.current.push([simTime, s.T]);
        if (phase === 'cooking' && (s.brown > 1.3 || s.time > MAX_SECONDS) && !ended) {
          s.onHeat = false;
          setPhase('cooling');
        }
        if (phase === 'cooling') {
          coolTime += step;
          if (!ended && coolTime > 20 && (s.T < 250 || reduce)) {
            ended = true;
            setResult(judge(s));
            setPhase('done');
          }
        }
      }
      draw(now);
      if (phase === 'cooking' || phase === 'cooling') raf = requestAnimationFrame(frame);
    };

    resize();
    simTime = historyRef.current.length ? historyRef.current[historyRef.current.length - 1][0] : 0;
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
  }, [phase, heatId]);

  useEffect(() => {
    if (result === GOAL) awardYolk(RECIPE.id, 'lab');
  }, [result]);

  useGSAP(
    () => {
      if (!result || !resultRef.current) return;
      resultRef.current.focus({ preventScroll: true });
      if (window.matchMedia('(max-width: 820px)').matches) scrollToElement(resultRef.current);
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      gsap.from(resultRef.current, { y: 24, opacity: 0, duration: 0.5, ease: 'power3.out' });
    },
    { dependencies: [result] }
  );

  const start = () => {
    setPhase('cooking');
    if (window.matchMedia('(max-width: 820px)').matches) scrollToElement(document.querySelector('.lab-col'));
  };
  const takeOff = () => {
    simRef.current.onHeat = false;
    setPhase('cooling');
  };
  const reset = () => {
    setResult(null);
    setGuess(null);
    setPhase('ready');
  };

  const text = result && explain(result);
  const guessText = predictions.find((p) => p.id === guess)?.text;
  const locked = phase !== 'ready';

  return (
    <main className="lab lab-split lab-butter">
      <div className="lab-intro">
        <a className="back-link" href={pageHref('recipe', RECIPE.id)} onClick={linkTo('recipe', RECIPE.id)}>
          {RECIPE.name}
        </a>
        <h1 className="lab-title">Butter Lab</h1>
        <p className="lab-lede">
          Melt butter in a pan and watch its temperature. Take it off the heat when it turns nutty brown, before it
          burns.
        </p>
      </div>

      <div className="lab-controls">
        <fieldset className="predict" disabled={locked}>
          <legend>Pick the heat</legend>
          <ul className="options">
            {HEATS.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  className={`option ${heatId === h.id ? 'is-picked' : ''}`}
                  aria-pressed={heatId === h.id}
                  onClick={() => setHeatId(h.id)}
                >
                  {h.text}
                </button>
              </li>
            ))}
          </ul>
        </fieldset>

        <fieldset className="predict" disabled={locked}>
          <legend>What will the butter’s temperature do?</legend>
          <ul className="options">
            {predictions.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className={`option ${guess === p.id ? 'is-picked' : ''}`}
                  aria-pressed={guess === p.id}
                  onClick={() => setGuess(p.id)}
                >
                  {p.text}
                </button>
              </li>
            ))}
          </ul>
        </fieldset>
      </div>

      <div className="lab-col">
        <div className="lab-stage">
          <canvas
            ref={canvasRef}
            className="lab-canvas"
            role="img"
            aria-label="Butter in a pan seen from above, with a graph of its temperature over time."
          />
          <dl className="lab-readouts">
            <div>
              <dt>On the heat</dt>
              <dd ref={clockRef}>0:00</dd>
            </div>
            <div>
              <dt>Butter</dt>
              <dd>
                <span ref={tempRef}>40</span>°F
              </dd>
            </div>
            <div>
              <dt>In the pan</dt>
              <dd ref={stageRef} className="readout-word">
                Cold
              </dd>
            </div>
          </dl>
        </div>
        {phase !== 'done' && (
          <div className="shake-actions">
            {phase === 'ready' && (
              <button type="button" className="button shake-button" disabled={!guess} onClick={start}>
                Turn on the burner
              </button>
            )}
            {phase === 'cooking' && (
              <button type="button" className="button shake-button is-shaking" onClick={takeOff}>
                Take it off the heat
              </button>
            )}
            {phase === 'cooling' && <p className="lab-hint">Off the heat. The hot pan is still cooking it…</p>}
            {phase === 'ready' && (
              <p className="lab-hint">
                {guess ? 'Listen with your eyes: when the foam stops, browning is close.' : 'Pick a prediction first.'}
              </p>
            )}
          </div>
        )}
      </div>

      {result && (
        <section className="lab-result lab-after" ref={resultRef} tabIndex={-1} aria-live="polite">
          <h2>{text.title}</h2>
          <p>{text.text}</p>
          <p className="lab-verdict">
            Your prediction: “{guessText}”{' '}
            {guess === 'stuck'
              ? 'That’s what happened: it stayed at 212°F until the water was gone.'
              : 'Look at the graph: the temperature got stuck at 212°F while the water boiled off.'}
          </p>
          {result === GOAL && (
            <p className="lab-earned">
              <Yolk earned size="sm" pop />
              <span>
                You earned the Butter Lab yolk.{' '}
                <a href={pageHref('recipe', RECIPE.id)} onClick={linkTo('recipe', RECIPE.id)}>
                  Back to {RECIPE.name.toLowerCase()}
                </a>
              </span>
            </p>
          )}
          <details>
            <summary>Why does the temperature get stuck?</summary>
            <p>
              Butter is about one-sixth water. While that water is boiling, the heat from the pan goes into turning water
              into steam instead of making the butter hotter, so it stays near 212°F. Once the water is gone, the
              temperature climbs fast, and browning starts.
            </p>
          </details>
          <div className="step-actions">
            <button type="button" className="button" onClick={reset}>
              Try again
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

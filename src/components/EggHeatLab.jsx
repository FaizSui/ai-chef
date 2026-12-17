import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { linkTo, pageHref } from '../lib/route.js';
import { scrollToElement } from '../lib/useLenis.js';
import { awardYolk } from '../lib/yolks.js';
import { recipes } from '../data/recipes.js';
import { Yolk } from './Yolk.jsx';
import {
  SIZES, predictions, createEgg, heat, judge, explain, minutesToHard, formatClock, ringCount,
  YOLK_FRACTION, BOIL_F, ICE_F, LAB_SPEED, MAX_SECONDS, ICE_SECONDS, GOAL,
} from '../data/eggheat.js';

gsap.registerPlugin(useGSAP);

const RECIPE = recipes.find((r) => r.lab === 'egg-heat');
const YOLK_EDGE = Math.round(YOLK_FRACTION * ringCount);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const RAW_WHITE = [214, 224, 232, 0.6];
const SET_WHITE = [251, 251, 248, 1];
const RAW_YOLK = [255, 168, 18, 1];
const SET_YOLK = [246, 214, 112, 1];
const GREEN = [140, 140, 96, 1];
const rgba = (c) => `rgba(${c[0] | 0}, ${c[1] | 0}, ${c[2] | 0}, ${c[3].toFixed(2)})`;

export default function EggHeatLab() {
  const [size, setSize] = useState('large');
  const [guess, setGuess] = useState(null);
  const [phase, setPhase] = useState('ready'); // ready → boiling → ice → done
  const [result, setResult] = useState(null);
  const canvasRef = useRef(null);
  const eggRef = useRef(createEgg('large'));
  const clockRef = useRef(null);
  const whiteRef = useRef(null);
  const centerRef = useRef(null);
  const resultRef = useRef(null);
  const timeRef = useRef(0);

  const sizeText = SIZES.find((s) => s.id === size).text;
  const guessText = predictions.find((p) => p.id === guess)?.text;

  // A fresh egg whenever the size changes or the lab resets.
  useEffect(() => {
    if (phase === 'ready') {
      eggRef.current = createEgg(size);
      timeRef.current = 0;
    }
  }, [size, phase]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0;
    let H = 0;
    let raf = 0;
    let last = performance.now();
    let iceTime = 0;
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

    // An egg outline, a little narrower at the top. f scales it toward the middle.
    const eggPath = (cx, cy, a, f) => {
      const p = new Path2D();
      for (let i = 0; i <= 64; i++) {
        const t = (i / 64) * Math.PI * 2;
        const x = cx + Math.sin(t) * a * 0.78 * f * (1 + 0.1 * Math.cos(t));
        const y = cy - Math.cos(t) * a * f;
        if (i === 0) p.moveTo(x, y);
        else p.lineTo(x, y);
      }
      p.closePath();
      return p;
    };

    const draw = (now) => {
      ctx.clearRect(0, 0, W, H);
      const egg = eggRef.current;
      const scale = egg.radius / 0.024; // jumbo fills the frame
      const a = Math.min(H * 0.4, W * 0.5) * scale;
      const cx = W / 2;
      const cy = H / 2;
      const t = now / 1000;

      // the water bath
      if (phase === 'boiling' || phase === 'ice') {
        const bath = eggPath(cx, cy, Math.min(H * 0.47, W * 0.6), 1);
        ctx.fillStyle = phase === 'ice' ? 'rgba(196, 214, 232, 0.55)' : 'rgba(150, 172, 200, 0.3)';
        ctx.fill(bath);
        if (!reduce && phase === 'boiling') {
          ctx.strokeStyle = 'rgba(26,34,48,0.25)';
          ctx.lineWidth = 1.2;
          for (let i = 0; i < 26; i++) {
            const side = i % 2 ? 1 : -1;
            const x = cx + side * (a * 0.86 + ((i * 37) % 23)) ;
            const y = cy + a - (((t * (40 + (i % 5) * 12) + i * 29) % (a * 2)));
            ctx.beginPath();
            ctx.arc(x, y, 2 + (i % 3), 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        if (phase === 'ice') {
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.strokeStyle = 'rgba(26,34,48,0.2)';
          [[-1, -0.7, 0.3], [1, -0.4, -0.2], [-1, 0.5, 0.5], [1, 0.75, 0.1]].forEach(([s, yy, rot]) => {
            ctx.save();
            ctx.translate(cx + s * a * 0.98, cy + yy * a);
            ctx.rotate(rot);
            ctx.beginPath();
            ctx.roundRect(-11, -11, 22, 22, 4);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          });
        }
      }

      // cross-section, ring by ring from the shell inward
      for (let i = ringCount; i >= 0; i--) {
        const f = Math.max(0.03, i / ringCount);
        const peak = egg.max[i];
        let c;
        if (i > YOLK_EDGE) {
          c = mix(RAW_WHITE, SET_WHITE, clamp01((peak - 140) / 40));
        } else {
          c = mix(RAW_YOLK, SET_YOLK, clamp01((peak - 145) / 20));
          if (i >= YOLK_EDGE - 3) c = mix(c, GREEN, clamp01((egg.hot - 150) / 150) * (1 - (YOLK_EDGE - i) / 4));
        }
        ctx.fillStyle = rgba(c);
        ctx.fill(eggPath(cx, cy, a, f));
      }
      // glossy highlight on a runny yolk center
      const runny = 1 - clamp01((egg.max[0] - 145) / 20);
      if (runny > 0) {
        ctx.fillStyle = `rgba(255,255,255,${0.35 * runny})`;
        ctx.beginPath();
        ctx.ellipse(cx - a * 0.16, cy - a * 0.22, a * 0.1, a * 0.06, -0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#1A2230';
      ctx.lineWidth = 2.5;
      ctx.stroke(eggPath(cx, cy, a, 1));

      clockRef.current.textContent = formatClock(timeRef.current);
      whiteRef.current.textContent = Math.round(egg.T[YOLK_EDGE + 1]);
      centerRef.current.textContent = Math.round(egg.T[0]);
    };

    const frame = (now) => {
      const dt = Math.min(0.25, (now - last) / 1000); // a slow frame shouldn’t slow the clock
      last = now;
      const egg = eggRef.current;
      if (phase === 'boiling') {
        heat(egg, dt * LAB_SPEED, BOIL_F);
        timeRef.current += dt * LAB_SPEED;
        if (timeRef.current >= MAX_SECONDS && !ended) {
          ended = true;
          setPhase('ice');
        }
      } else if (phase === 'ice') {
        const step = reduce ? ICE_SECONDS : dt * 60;
        heat(egg, step, ICE_F);
        iceTime += step;
        if (iceTime >= ICE_SECONDS && !ended) {
          ended = true;
          setResult(judge(egg));
          setPhase('done');
        }
      }
      draw(now);
      if (phase === 'boiling' || phase === 'ice') raf = requestAnimationFrame(frame);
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
  }, [phase, size]);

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
    setPhase('boiling');
    if (window.matchMedia('(max-width: 820px)').matches) scrollToElement(document.querySelector('.lab-col'));
  };

  const reset = () => {
    setResult(null);
    setGuess(null);
    setPhase('ready');
  };

  const text = result && explain(result, minutesToHard(size), sizeText);
  const locked = phase !== 'ready';

  return (
    <main className="lab lab-split lab-egg">
      <div className="lab-intro">
        <a className="back-link" href={pageHref('recipe', RECIPE.id)} onClick={linkTo('recipe', RECIPE.id)}>
          {RECIPE.name}
        </a>
        <h1 className="lab-title">Egg Heat Lab</h1>
        <p className="lab-lede">
          Drop a fridge-cold egg into boiling water and watch the heat move in from the shell. Take it out at the right
          moment to get a firm white and a runny yolk.
        </p>
      </div>

      <div className="lab-controls">
        <fieldset className="predict" disabled={locked}>
          <legend>Pick an egg</legend>
          <ul className="options">
            {SIZES.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className={`option ${size === s.id ? 'is-picked' : ''}`}
                  aria-pressed={size === s.id}
                  onClick={() => setSize(s.id)}
                >
                  {s.text}
                </button>
              </li>
            ))}
          </ul>
        </fieldset>

        <fieldset className="predict" disabled={locked}>
          <legend>How long until the yolk is firm all the way to the middle?</legend>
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
            aria-label="An egg cut in half. As heat moves in from the shell, the clear white turns solid white and the yolk turns pale."
          />
          <dl className="lab-readouts">
            <div>
              <dt>Time in the pot</dt>
              <dd ref={clockRef}>0:00</dd>
            </div>
            <div>
              <dt>White next to yolk</dt>
              <dd>
                <span ref={whiteRef}>40</span>°F
              </dd>
            </div>
            <div>
              <dt>Yolk center</dt>
              <dd>
                <span ref={centerRef}>40</span>°F
              </dd>
            </div>
          </dl>
        </div>
        {phase !== 'done' && (
          <div className="shake-actions">
            {phase === 'ready' && (
              <button type="button" className="button shake-button" disabled={!guess} onClick={start}>
                Lower the egg in
              </button>
            )}
            {phase === 'boiling' && (
              <button type="button" className="button shake-button is-shaking" onClick={() => setPhase('ice')}>
                Take it out
              </button>
            )}
            {phase === 'ice' && <p className="lab-hint">Cooling in ice water…</p>}
            {phase === 'ready' && (
              <p className="lab-hint">{guess ? 'The clock runs 40 times faster than real life.' : 'Pick a prediction first.'}</p>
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
            {guess === '10' ? 'That’s about right.' : 'Look at the clock next time the center turns pale.'}
          </p>
          {result === GOAL && (
            <p className="lab-earned">
              <Yolk earned size="sm" pop />
              <span>
                You earned the Egg Heat Lab yolk.{' '}
                <a href={pageHref('recipe', RECIPE.id)} onClick={linkTo('recipe', RECIPE.id)}>
                  Back to {RECIPE.name.toLowerCase()}
                </a>
              </span>
            </p>
          )}
          <details>
            <summary>Why does the middle cook last?</summary>
            <p>
              Heat moves from hot to cold, one layer at a time: water to shell, shell to white, white to yolk. The middle
              is the farthest from the water, so it heats up last. Even in the ice water, the hot outer layers keep
              passing heat inward for a little while. A bigger egg takes longer because the heat has farther to go.
            </p>
          </details>
          <div className="step-actions">
            <button type="button" className="button" onClick={reset}>
              Try another egg
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

import { useRef, useState } from 'react';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import ShakerJars from './ShakerJars.jsx';
import { linkTo, pageHref } from '../lib/route.js';
import { scrollToElement } from '../lib/useLenis.js';
import { awardYolk } from '../lib/yolks.js';
import { recipes } from '../data/recipes.js';
import { predictions, outcome, explain } from '../data/shaker.js';
import { Yolk } from './Yolk.jsx';

gsap.registerPlugin(useGSAP);

const RECIPE = recipes.find((r) => r.lab === 'shaker');
const ADD = [
  { id: 'mustard', text: '1 teaspoon of mustard' },
  { id: 'honey', text: '1 teaspoon of honey' },
];

export default function ShakerLab() {
  const [mine, setMine] = useState({ mustard: false, honey: false });
  const [guess, setGuess] = useState(null);
  const [phase, setPhase] = useState('ready'); // ready → shaking → watching
  const [shakeStart, setShakeStart] = useState(0);
  const [hold, setHold] = useState(0);
  const [result, setResult] = useState(null);
  const resultRef = useRef(null);
  const startRef = useRef(0);

  const locked = phase !== 'ready';
  const guessText = predictions.find((p) => p.id === guess)?.text;
  const text = result && explain(result);

  const startShake = () => {
    if (phase !== 'ready' || !guess) return;
    startRef.current = performance.now();
    setShakeStart(startRef.current);
    setPhase('shaking');
  };

  const stopShake = () => {
    if (phase !== 'shaking') return;
    setHold((performance.now() - startRef.current) / 1000);
    setPhase('watching');
  };

  const onSettled = () => {
    const r = outcome(hold, mine);
    if (r.id === 'stayed') awardYolk(RECIPE.id, 'lab');
    setResult(r);
  };

  const reset = () => {
    setPhase('ready');
    setResult(null);
    setGuess(null);
    setHold(0);
  };

  // The result panel unfolds once the jars have had their 10 minutes.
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

  return (
    <main className="lab lab-split lab-shaker">
      <div className="lab-intro">
        <a className="back-link" href={pageHref('recipe', RECIPE.id)} onClick={linkTo('recipe', RECIPE.id)}>
          {RECIPE.name}
        </a>
        <h1 className="lab-title">Shaker Lab</h1>
        <p className="lab-lede">
          Two jars of oil and vinegar. Add helpers to your jar, shake both, and watch which one comes apart first.
          Can you keep yours mixed for 10 minutes?
        </p>
      </div>

      <div className="lab-controls">
        <fieldset className="predict" disabled={locked}>
          <legend>What goes in your jar?</legend>
          <ul className="options">
            {ADD.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  className={`option is-check ${mine[a.id] ? 'is-picked' : ''}`}
                  aria-pressed={mine[a.id]}
                  onClick={() => setMine((m) => ({ ...m, [a.id]: !m[a.id] }))}
                >
                  {a.text}
                </button>
              </li>
            ))}
          </ul>
        </fieldset>

        <fieldset className="predict" disabled={locked}>
          <legend>Which jar will stay mixed longer?</legend>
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
        <ShakerJars mine={mine} phase={phase} shakeStart={shakeStart} hold={hold} onSettled={onSettled} />
        {phase !== 'watching' && (
          <div className="shake-actions">
            <button
              type="button"
              className={`button shake-button ${phase === 'shaking' ? 'is-shaking' : ''}`}
              disabled={!guess}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId); // keep shaking if the finger slides off
                } catch {
                  /* no active pointer to capture */
                }
                startShake();
              }}
              onPointerUp={stopShake}
              onPointerCancel={stopShake}
              onKeyDown={(e) => {
                if (e.key !== ' ' && e.key !== 'Enter') return;
                e.preventDefault();
                if (!e.repeat) startShake();
              }}
              onKeyUp={(e) => {
                if (e.key === ' ' || e.key === 'Enter') stopShake();
              }}
              onBlur={stopShake}
              onContextMenu={(e) => e.preventDefault()}
            >
              {phase === 'shaking' ? 'Shaking… let go to stop' : 'Hold to shake both jars'}
            </button>
            <p className="lab-hint">
              {guess ? 'Press and hold. The longer you shake, the smaller the oil droplets get.' : 'Pick a prediction first.'}
            </p>
          </div>
        )}
      </div>

      {result && (
        <section className="lab-result lab-after" ref={resultRef} tabIndex={-1} aria-live="polite">
          <h2>{text.title}</h2>
          <p>{text.text}</p>
          <p className="lab-verdict">
            Your prediction: “{guessText}”{' '}
            {guess === result.guess ? 'That’s what happened.' : 'That’s not what happened this time. Compare the two jars.'}
          </p>
          {result.id === 'stayed' && (
            <p className="lab-earned">
              <Yolk earned size="sm" pop />
              <span>
                You earned the Shaker Lab yolk.{' '}
                <a href={pageHref('recipe', RECIPE.id)} onClick={linkTo('recipe', RECIPE.id)}>
                  Back to {RECIPE.name.toLowerCase()}
                </a>
              </span>
            </p>
          )}
          <details>
            <summary>Why do tiny droplets last longer?</summary>
            <p>
              Oil droplets float up because oil is less dense than vinegar. Big droplets float up fast, tiny ones very
              slowly: a droplet half as wide rises about four times slower. Without mustard, droplets that bump into
              each other merge into bigger ones, so they speed up. Mustard coats them so they stay small.
            </p>
          </details>
          <div className="step-actions">
            <button type="button" className="button" onClick={reset}>
              Empty the jars
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

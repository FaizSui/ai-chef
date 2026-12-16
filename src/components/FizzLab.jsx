import { useRef, useState } from 'react';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import FizzGlass from './FizzGlass.jsx';
import { linkTo, pageHref } from '../lib/route.js';
import { scrollToElement } from '../lib/useLenis.js';
import { awardYolk } from '../lib/yolks.js';
import { recipes } from '../data/recipes.js';
import { Yolk } from './Yolk.jsx';

const RECIPE = recipes.find((r) => r.lab === 'fizz');
import { SODA, VINEGAR, predictions, outcomeFor, explain, formatTsp, formatTbsp } from '../data/fizz.js';

gsap.registerPlugin(useGSAP);

export default function FizzLab() {
  const [soda, setSoda] = useState(2);
  const [vinegar, setVinegar] = useState(4);
  const [guess, setGuess] = useState(null);
  const [pourKey, setPourKey] = useState(null);
  const [settled, setSettled] = useState(false);
  const resultRef = useRef(null);

  const poured = pourKey !== null;
  const outcome = outcomeFor(soda, vinegar);
  const result = explain(outcome, soda);
  const guessText = predictions.find((p) => p.id === guess)?.text;

  const pour = () => {
    setPourKey(Date.now());
    // On a phone the glass sits above the controls: bring it into view.
    if (window.matchMedia('(max-width: 820px)').matches) scrollToElement(document.querySelector('.fizz-col'));
  };

  const reset = () => {
    setPourKey(null);
    setSettled(false);
    setGuess(null);
  };

  // The result panel unfolds once the fizzing settles.
  useGSAP(
    () => {
      if (!settled || !resultRef.current) return;
      resultRef.current.focus({ preventScroll: true });
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      gsap.from(resultRef.current, { y: 24, opacity: 0, duration: 0.5, ease: 'power3.out' });
    },
    { dependencies: [settled] }
  );

  return (
    <main className="lab">
      <div className="lab-intro">
        <a className="back-link" href={pageHref('recipe', 'pancakes')} onClick={linkTo('recipe', 'pancakes')}>
          Fizzy fluffy pancakes
        </a>
        <h1 className="lab-title">Fizz Lab</h1>
        <p className="lab-lede">
          Put baking soda in a glass, pour in vinegar and watch what happens. Then change the amounts and find the mix
          where nothing is left over.
        </p>
      </div>

        <div className="lab-controls">
          <Stepper
            label="Baking soda"
            value={soda}
            format={formatTsp}
            range={SODA}
            disabled={poured}
            onChange={setSoda}
          />
          <Stepper
            label="Vinegar"
            value={vinegar}
            format={formatTbsp}
            range={VINEGAR}
            disabled={poured}
            onChange={setVinegar}
          />

          {!settled && (
            <fieldset className="predict" disabled={poured}>
              <legend>What do you think will happen?</legend>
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
          )}

          {!poured && (
            <div className="step-actions">
              <button type="button" className="button" disabled={!guess} onClick={pour}>
                Pour in the vinegar
              </button>
              {!guess && <p className="lab-hint">Pick a prediction first.</p>}
            </div>
          )}

          {settled && (
            <section className="lab-result" ref={resultRef} tabIndex={-1} aria-live="polite">
              <h2>{result.title}</h2>
              <p>{result.text}</p>
              <p className="lab-verdict">
                Your prediction: “{guessText}”{' '}
                {guess === outcome
                  ? 'That’s what happened.'
                  : 'That’s not what happened this time. Look at what’s left in the glass.'}
              </p>
              {outcome === 'balanced' && (
                <p className="lab-earned">
                  <Yolk earned size="sm" pop />
                  <span>
                    You earned the Fizz Lab yolk.{' '}
                    <a href={pageHref('recipe', RECIPE.id)} onClick={linkTo('recipe', RECIPE.id)}>
                      Back to {RECIPE.name.toLowerCase()}
                    </a>
                  </span>
                </p>
              )}
              <details>
                <summary>How do I get a perfect match?</summary>
                <p>
                  About 4 tablespoons of vinegar (that’s ¼ cup) use up 1 teaspoon of baking soda. Every teaspoon that
                  reacts makes roughly 1.3 liters of carbon dioxide, more than half a big soda bottle.
                </p>
              </details>
              <div className="step-actions">
                <button type="button" className="button" onClick={reset}>
                  Empty the glass
                </button>
              </div>
            </section>
          )}
        </div>

      <div className="fizz-col">
          <FizzGlass soda={soda} vinegar={vinegar} pourKey={pourKey} onSettled={() => {
              if (outcome === 'balanced') awardYolk(RECIPE.id, 'lab');
              setSettled(true);
            }} />
      </div>
    </main>
  );
}

function Stepper({ label, value, format, range, disabled, onChange }) {
  const id = `stepper-${label.replace(/\s+/g, '-').toLowerCase()}`;
  return (
    <div className="stepper" role="group" aria-labelledby={id}>
      <span id={id} className="stepper-label">
        {label}
      </span>
      <div className="stepper-control">
        <button
          type="button"
          aria-label={`Less ${label.toLowerCase()}`}
          disabled={disabled || value <= range.min}
          onClick={() => onChange(Math.max(range.min, value - range.step))}
        >
          −
        </button>
        <output aria-live="polite">{format(value)}</output>
        <button
          type="button"
          aria-label={`More ${label.toLowerCase()}`}
          disabled={disabled || value >= range.max}
          onClick={() => onChange(Math.min(range.max, value + range.step))}
        >
          +
        </button>
      </div>
    </div>
  );
}

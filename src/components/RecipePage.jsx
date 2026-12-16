import { useRef, useState } from 'react';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { useProgress } from '../lib/useProgress.js';
import { linkTo, pageHref } from '../lib/route.js';
import { useYolks, awardYolk, earnedFor } from '../lib/yolks.js';
import { Yolk, YolkRow } from './Yolk.jsx';

gsap.registerPlugin(useGSAP);

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function RecipePage({ recipe }) {
  const [progress, update, reset] = useProgress(recipe.id);
  const { phase, step, revealed } = progress;
  const total = recipe.steps.length;
  const doneSteps = phase === 'cook' ? step : total;

  return (
    <div className="recipe">
      <aside className="recipe-side">
        <a className="back-link" href={pageHref()} onClick={linkTo()}>
          All recipes
        </a>
        <h1 className="recipe-name">{recipe.name}</h1>
        <p className="recipe-meta">
          {recipe.makes}
          <br />
          {recipe.time}
        </p>
        <Goals recipe={recipe} />
        <Ingredients items={recipe.ingredients} checked={progress.checked} onChange={(checked) => update({ checked })} />
      </aside>

      <main className="recipe-main">
        <ol className="progress" aria-label={`${doneSteps} of ${total} steps done`}>
          {recipe.steps.map((_, i) => (
            <li key={i} className={i < doneSteps ? 'is-done' : i === step && phase === 'cook' ? 'is-current' : ''} />
          ))}
        </ol>

        {phase === 'cook' && (
          <Step
            key={step}
            index={step}
            total={total}
            data={recipe.steps[step]}
            revealed={revealed}
            onReveal={() => update({ revealed: true })}
            onNext={() =>
              {
              if (step + 1 < total) return update({ step: step + 1, revealed: false });
              awardYolk(recipe.id, 'cooked');
              return update({ phase: 'quiz' });
            }
            }
            onBack={step > 0 ? () => update({ step: step - 1, revealed: true }) : null}
          />
        )}

        {phase === 'quiz' && (
          <Quiz
            quiz={recipe.quiz}
            answer={progress.answer}
            onAnswer={(answer) => {
              if (recipe.quiz.options[answer].correct) awardYolk(recipe.id, 'quiz');
              update({ answer });
            }}
            onFinish={() => update({ phase: 'done' })}
            onBack={() => update({ phase: 'cook', step: total - 1, revealed: true })}
          />
        )}

        {phase === 'done' && <Done recipe={recipe} onRestart={reset} />}
      </main>
    </div>
  );
}

function Ingredients({ items, checked, onChange }) {
  const [open] = useState(() => window.matchMedia('(min-width: 821px)').matches);
  const toggle = (i) => onChange(checked.includes(i) ? checked.filter((x) => x !== i) : [...checked, i]);

  return (
    <details className="ingredients" open={open}>
      <summary>
        Ingredients <span className="ingredients-count">{checked.length} of {items.length} ready</span>
      </summary>
      <ul>
        {items.map((item, i) => (
          <li key={item}>
            <label>
              <input type="checkbox" checked={checked.includes(i)} onChange={() => toggle(i)} />
              <span>{item}</span>
            </label>
          </li>
        ))}
      </ul>
    </details>
  );
}

function Step({ index, total, data, revealed, onReveal, onNext, onBack }) {
  const root = useRef(null);
  const wasRevealed = useRef(revealed);

  // A new step slides in when the student moves to it.
  useGSAP(
    () => {
      root.current.querySelector('.step-text').focus({ preventScroll: true });
      if (reduceMotion()) return;
      gsap.from('.step-body', { y: 28, opacity: 0, duration: 0.5, ease: 'power3.out' });
    },
    { scope: root }
  );

  // The science panel unfolds when they press "I did this".
  useGSAP(
    () => {
      if (!revealed || wasRevealed.current) return;
      wasRevealed.current = true;
      if (reduceMotion()) return;
      gsap.from('.tidbit', { height: 0, opacity: 0, duration: 0.55, ease: 'power3.out', clearProps: 'height' });
    },
    { scope: root, dependencies: [revealed] }
  );

  const last = index + 1 === total;

  return (
    <article className="step" ref={root}>
      <p className="step-count" aria-hidden="true">
        <span className="step-num">{index + 1}</span>
        <span className="step-of">of {total}</span>
      </p>

      <div className="step-body">
        {data.adult && <p className="adult-note">Do this step with an adult.</p>}
        <h2 className="step-text" tabIndex={-1}>
          <span className="visually-hidden">
            Step {index + 1} of {total}.{' '}
          </span>
          {data.text}
        </h2>

        <div className="step-actions">
          <button type="button" className="button" onClick={revealed ? onNext : onReveal}>
            {revealed ? (last ? 'Take the quiz' : 'Next step') : 'I did this'}
          </button>
          {onBack && (
            <button type="button" className="text-button" onClick={onBack}>
              Previous step
            </button>
          )}
        </div>

        {revealed && (
          <section className="tidbit" aria-label="What's happening">
            <div className="tidbit-inner">
              <h3>What’s happening</h3>
              <p>{data.tidbit}</p>
              <details>
                <summary>Tell me more</summary>
                <p>{data.more}</p>
              </details>
            </div>
          </section>
        )}
      </div>
    </article>
  );
}

function Quiz({ quiz, answer, onAnswer, onFinish, onBack }) {
  const root = useRef(null);
  const chosen = answer === null ? null : quiz.options[answer];

  useGSAP(
    () => {
      root.current.querySelector('.step-text').focus({ preventScroll: true });
      if (reduceMotion()) return;
      gsap.from('.step-body', { y: 28, opacity: 0, duration: 0.5, ease: 'power3.out' });
    },
    { scope: root }
  );

  return (
    <article className="step quiz" ref={root}>
      <p className="step-count" aria-hidden="true">
        <span className="step-num">?</span>
      </p>
      <div className="step-body">
        <h2 className="step-text" tabIndex={-1}>
          {quiz.question}
        </h2>
        <ul className="options">
          {quiz.options.map((o, i) => {
            const state = answer === i ? (o.correct ? 'is-right' : 'is-wrong') : '';
            return (
              <li key={o.text}>
                <button
                  type="button"
                  className={`option ${state}`}
                  aria-pressed={answer === i}
                  disabled={chosen?.correct}
                  onClick={() => onAnswer(i)}
                >
                  {o.text}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="feedback" aria-live="polite">
          {chosen && chosen.feedback}
          {chosen && !chosen.correct && ' Pick another answer.'}
        </p>
        <div className="step-actions">
          {chosen?.correct && (
            <button type="button" className="button" onClick={onFinish}>
              Finish the recipe
            </button>
          )}
          <button type="button" className="text-button" onClick={onBack}>
            Back to the last step
          </button>
        </div>
      </div>
    </article>
  );
}

function Goals({ recipe }) {
  const earned = earnedFor(useYolks(), recipe);
  return (
    <section className="goals" aria-labelledby="goals-title">
      <h2 id="goals-title" className="goals-title">
        Earn {recipe.goals.length} yolks
      </h2>
      <ul>
        {recipe.goals.map((g, i) => (
          <li key={g.id} className={earned[i] ? 'is-earned' : ''}>
            <Yolk earned={earned[i]} size="sm" />
            <span>
              {g.id === 'lab' ? (
                <a href={pageHref('lab', recipe.lab)} onClick={linkTo('lab', recipe.lab)}>
                  {g.text}
                </a>
              ) : (
                g.text
              )}
              {earned[i] && <span className="visually-hidden"> (earned)</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Done({ recipe, onRestart }) {
  const root = useRef(null);
  const earned = earnedFor(useYolks(), recipe);
  const labDone = earned[recipe.goals.findIndex((g) => g.id === 'lab')];

  useGSAP(
    () => {
      root.current.querySelector('.step-text').focus({ preventScroll: true });
    },
    { scope: root }
  );

  return (
    <article className="step done" ref={root}>
      <div className="step-body">
        <h2 className="step-text" tabIndex={-1}>
          You made {recipe.name.toLowerCase()}.
        </h2>
        <p className="done-yolks">
          <YolkRow earned={earned} size="lg" />
          <span>
            {earned.filter(Boolean).length} of {earned.length} yolks
          </span>
        </p>
        <p className="done-summary">
          Along the way you saw an acid and a base react to make a gas, bubbles grow in the heat, and the Maillard
          reaction turn the outside golden brown.
        </p>
        {!labDone && (
          <p className="done-next">
            For the last yolk, open the Fizz Lab: mix baking soda and vinegar yourself and find the perfect amounts.
          </p>
        )}
        <div className="step-actions">
          {!labDone && (
            <a className="button" href={pageHref('lab', recipe.lab)} onClick={linkTo('lab', recipe.lab)}>
              Open the Fizz Lab
            </a>
          )}
          <a className={labDone ? 'button' : 'text-button'} href={pageHref()} onClick={linkTo()}>
            Back to all recipes
          </a>
          <button type="button" className="text-button" onClick={onRestart}>
            Cook it again
          </button>
        </div>
      </div>
    </article>
  );
}

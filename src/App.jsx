import { lazy, Suspense } from 'react';
import { useLenis } from './lib/useLenis.js';
import { useRoute, linkTo, pageHref } from './lib/route.js';
import Hero from './components/Hero.jsx';
import RecipePage from './components/RecipePage.jsx';
import FizzLab from './components/FizzLab.jsx';
import ShakerLab from './components/ShakerLab.jsx';
import EggHeatLab from './components/EggHeatLab.jsx';
import ButterLab from './components/ButterLab.jsx';

// Quality spikes for the simulation rebuild. Not linked from anywhere; open ?spike=pot.
const SPIKES = { pot: lazy(() => import('./spikes/PotSpike.jsx')) };

const LABS = { fizz: FizzLab, shaker: ShakerLab, 'egg-heat': EggHeatLab, butter: ButterLab };
import { recipes, findRecipe } from './data/recipes.js';
import { useYolks, earnedFor, clearAllProgress } from './lib/yolks.js';
import { Yolk, YolkRow } from './components/Yolk.jsx';

const playable = recipes.filter((r) => r.goals);
const TOTAL_YOLKS = playable.reduce((n, r) => n + r.goals.length, 0);

export default function App() {
  const spike = SPIKES[new URLSearchParams(window.location.search).get('spike')];
  if (spike) {
    const Spike = spike;
    return (
      <Suspense fallback={null}>
        <Spike />
      </Suspense>
    );
  }
  return <Site />;
}

function Site() {
  useLenis();
  const route = useRoute();
  const recipe = route.kind === 'recipe' ? findRecipe(route.id) : null;
  const Lab = route.kind === 'lab' ? LABS[route.id] : null;
  const lab = Boolean(Lab);
  const page = recipe ? <RecipePage key={recipe.id} recipe={recipe} /> : Lab ? <Lab /> : <Home />;

  return (
    <>
      <header className="site-header">
        <a className="wordmark" href={pageHref()} onClick={linkTo()}>
          AI Chef
        </a>
        <div className="header-right">
          {!recipe && !lab && (
            <nav aria-label="Main">
              <a href="#recipes">Recipes</a>
              <a href="#about">About</a>
            </nav>
          )}
          <YolkCount />
        </div>
      </header>

      {page}

      <footer className="site-footer">
        <p>AI Chef, 2026. Cook with an adult whenever a recipe uses the stove.</p>
        <button type="button" className="text-button" onClick={clearProgress}>
          Clear my progress
        </button>
      </footer>
    </>
  );
}

function YolkCount() {
  const yolks = useYolks();
  const earned = playable.reduce((n, r) => n + earnedFor(yolks, r).filter(Boolean).length, 0);
  return (
    <span className="yolk-count" aria-label={`${earned} of ${TOTAL_YOLKS} yolks earned`}>
      <Yolk earned={earned > 0} size="sm" />
      <span aria-hidden="true">
        {earned} of {TOTAL_YOLKS}
      </span>
    </span>
  );
}

function clearProgress() {
  if (!window.confirm('Clear all yolks and saved recipe steps in this browser?')) return;
  clearAllProgress();
  window.location.reload();
}

function Home() {
  const yolks = useYolks();
  return (
    <main id="top">
      <Hero />

      <section id="recipes" className="recipes" aria-labelledby="recipes-title">
        <h2 id="recipes-title">Four recipes, four big ideas</h2>
        <ul className="recipe-list">
          {recipes.map((r) => (
            <li key={r.id} className="recipe-row">
              <h3>
                {r.steps ? (
                  <a href={pageHref('recipe', r.id)} onClick={linkTo('recipe', r.id)}>
                    {r.name}
                  </a>
                ) : (
                  r.name
                )}
              </h3>
              <p>{r.see}</p>
              <span className="recipe-subject">
                {r.goals ? <YolkRow earned={earnedFor(yolks, r)} size="sm" /> : 'Coming soon'}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section id="about" className="about" aria-labelledby="about-title">
        <h2 id="about-title">Why cook to learn science?</h2>
        <p>
          Every recipe is a small experiment. Bubbles, browning and melting are chemistry and physics you can see,
          smell and taste. AI Chef points them out while you cook, in a sentence or two, right when they happen.
        </p>
        <p>AI Chef is a research prototype about informal science learning for middle schoolers.</p>
      </section>
    </main>
  );
}

import { useLenis } from './lib/useLenis.js';
import { useRoute, linkTo, pageHref } from './lib/route.js';
import Hero from './components/Hero.jsx';
import RecipePage from './components/RecipePage.jsx';
import FizzLab from './components/FizzLab.jsx';
import { recipes, findRecipe } from './data/recipes.js';

export default function App() {
  useLenis();
  const route = useRoute();
  const recipe = route.kind === 'recipe' ? findRecipe(route.id) : null;
  const lab = route.kind === 'lab' && route.id === 'fizz';
  const page = recipe ? <RecipePage key={recipe.id} recipe={recipe} /> : lab ? <FizzLab /> : <Home />;

  return (
    <>
      <header className="site-header">
        <a className="wordmark" href={pageHref()} onClick={linkTo()}>
          AI Chef
        </a>
        {!recipe && !lab && (
          <nav aria-label="Main">
            <a href="#recipes">Recipes</a>
            <a href="#about">About</a>
          </nav>
        )}
      </header>

      {page}

      <footer className="site-footer">
        <p>AI Chef, 2026. Cook with an adult whenever a recipe uses the stove.</p>
      </footer>
    </>
  );
}

function Home() {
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
              <span className="recipe-subject">{r.steps ? 'Ready to cook' : 'Coming soon'}</span>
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

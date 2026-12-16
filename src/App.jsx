import { useLenis } from './lib/useLenis.js';
import Hero from './components/Hero.jsx';
import { recipes } from './data/recipes.js';

export default function App() {
  useLenis();

  return (
    <>
      <header className="site-header">
        <a className="wordmark" href="#top">
          AI Chef
        </a>
        <nav aria-label="Main">
          <a href="#recipes">Recipes</a>
          <a href="#about">About</a>
        </nav>
      </header>

      <main id="top">
        <Hero />

        <section id="recipes" className="recipes" aria-labelledby="recipes-title">
          <h2 id="recipes-title">Four recipes, four big ideas</h2>
          <ul className="recipe-list">
            {recipes.map((r) => (
              <li key={r.id} className="recipe-row">
                <h3>{r.name}</h3>
                <p>{r.see}</p>
                <span className="recipe-subject">{r.subject}</span>
              </li>
            ))}
          </ul>
          <p className="recipes-note">Recipes open here soon, each with a hands-on lab.</p>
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

      <footer className="site-footer">
        <p>AI Chef, 2026. Cook with an adult whenever a recipe uses the stove.</p>
      </footer>
    </>
  );
}

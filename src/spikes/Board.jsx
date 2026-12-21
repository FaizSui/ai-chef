import { COUNT, GOALS } from './guide.js';
import './board.css';

// The recipe board: an order ticket clipped up beside the pot. Everything the
// player reads is on it.
const DISH = { jammy: ['Soft-boiled egg', 'Firm white, runny yolk'], fudgy: ['Medium-boiled egg', 'Firm white, thick yolk'], hard: ['Hard-boiled egg', 'Firm white, firm yolk'] };

export function Board({ goal, index, children, name }) {
  const [dish, detail] = DISH[goal];
  return (
    <aside className="board" aria-label="Recipe board">
      <header>
        <svg viewBox="0 0 60 74" aria-hidden="true">
          <path d="M30 3 C46 3 57 26 57 43 C57 61 45 71 30 71 C15 71 3 61 3 43 C3 26 14 3 30 3 Z" fill="#fffefa" stroke="#5f4331" strokeWidth="3" />
          <circle cx="30" cy="45" r="15.5" fill={GOALS[goal].yolk} stroke="#c9680c" strokeWidth="2" />
        </svg>
        <div>
          <strong>{dish}</strong>
          <span>{detail}</span>
        </div>
        {index > 0 && index <= COUNT && <b aria-label={`Step ${index} of ${COUNT}`}>{index}/{COUNT}</b>}
      </header>
      <div className="board-body" key={name} aria-live="polite">{children}</div>
    </aside>
  );
}

/**
 * The lab part of boiling, one small thing at a time. The student either does one
 * action or reads one or two short sentences about what they are looking at.
 */
export function BoilLab({ game, phase, go }) {
  const press = (then) => () => {
    game.audio.press();
    then();
  };
  const read = (title, line, next) => (
    <>
      <h2>{title}</h2>
      <p>{line}</p>
      <button type="button" className="sim-action" onClick={press(next)}>Next</button>
    </>
  );
  if (phase === 'heat') {
    const warm = game.warm;
    return (
      <>
        <h2>{warm ? 'The molecules are speeding up!' : 'Turn the knob to heat the water.'}</h2>
        <p>{warm ? 'Hotter water means faster molecules.' : 'The pot is cut open so you can see the water molecules.'}</p>
        {!warm && <button type="button" className="sim-action" data-assist="true" onClick={press(() => game.setHeat(1))}>Heat it for me</button>}
      </>
    );
  }
  if (phase === 'boiling') return read('It’s boiling!', 'Some molecules break free and fly out of the pot. They’re a gas now.', () => go('high'));
  if (phase === 'high') {
    return (
      <>
        <h2>Now turn the knob to High.</h2>
        <p>Does the water get hotter?</p>
        <button type="button" className="sim-action" data-assist="true" onClick={press(() => game.setHeat(1))}>Turn it up for me</button>
      </>
    );
  }
  if (phase === 'same') return read('Still 212°F!', 'A bigger flame makes gas faster. It can’t make boiling water any hotter.', () => go('name'));
  return (
    <>
      <h2>You made a phase change.</h2>
      <p>That’s when something switches between solid, liquid and gas. Yours went from liquid to gas.</p>
      <button type="button" className="sim-action" onClick={press(() => go('gentle'))}>Next</button>
    </>
  );
}

import { useState } from 'react';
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

const LOW = 150;
const HIGH = 300;
const along = (f) => `${((f - LOW) / (HIGH - LOW)) * 100}%`;

/** A strip of thermometer: where the water is, and where the player thinks it will go. */
function Strip({ guess, onGuess }) {
  return (
    <div className="strip" style={{ '--now': along(212), '--guess': along(guess) }}>
      <p className="strip-now">Water 212°F</p>
      <div>
        <i />
        {onGuess && (
          <input type="range" min={LOW} max={HIGH} step="1" value={guess} onChange={(e) => onGuess(+e.target.value)} aria-label="Your guess for the water temperature on High" aria-valuetext={`${guess} degrees`} />
        )}
      </div>
      <p className="strip-guess">Your guess {guess}°F</p>
    </div>
  );
}

/**
 * The lab part of boiling. The player has a gentle boil going. They commit to a
 * guess, turn the flame up themselves, and see the number stay put while the
 * magnifier shows where the heat went.
 */
export function BoilLab({ game, phase, go, next }) {
  const [guess, setGuess] = useState(game.boilGuess ?? 212);
  if (phase === 'guess') {
    return (
      <>
        <h2>How hot will the water get on High?</h2>
        <p>The water is boiling at 212°F. Slide the marker to your guess.</p>
        <Strip guess={guess} onGuess={setGuess} />
        <button type="button" className="sim-action" onClick={() => { game.audio.press(); game.boilGuess = guess; go('test'); }}>Lock in my guess</button>
      </>
    );
  }
  if (phase === 'test') {
    return (
      <>
        <h2>Turn the knob to High.</h2>
        <p>Watch the temperature and the molecules.</p>
        <div className="board-wide"><Strip guess={guess} /></div>
        <button type="button" className="sim-action" data-assist="true" onClick={() => { game.audio.press(); game.setHeat(1); }}>Turn it up for me</button>
      </>
    );
  }
  return (
    <>
      <h2>It stayed at 212°F.</h2>
      <Strip guess={guess} />
      <p>The extra heat pulls more water molecules out of the liquid. They become the gas in the bubbles.</p>
      <p className="board-idea"><b>Phase change</b> When matter switches between solid, liquid and gas.</p>
      <button type="button" className="sim-action" onClick={() => { game.audio.press(); next(); }}>Next step</button>
    </>
  );
}

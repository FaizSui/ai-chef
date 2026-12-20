import { useEffect, useRef } from 'react';
import { MEDALS } from './medals.js';

const METAL = {
  gold: { face: '#ffc02e', edge: '#c97f00', shine: '#ffe79a', mark: '#8a5200' },
  silver: { face: '#d3dde0', edge: '#83949a', shine: '#ffffff', mark: '#4d5d63' },
  bronze: { face: '#d98a4b', edge: '#8c4a1c', shine: '#ffd0a6', mark: '#6b3410' },
};
const MARK = {
  pour: <path d="M32 18Q21 32 21 38a11 11 0 0 0 22 0Q43 32 32 18ZM26 38q0 5 6 6" />,
  flame: <path d="M32 18c2 8 11 11 11 21a11 11 0 0 1-22 0c0-5 3-8 5-11 1 4 3 5 4 5 1-5-1-9 2-15Z" />,
  timing: (
    <>
      <circle cx="32" cy="35" r="12" fill="none" strokeWidth="4" />
      <path d="M32 28v7l5 4M28 18h8" fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  peel: <path d="M32 18c7 0 12 11 12 18a12 12 0 0 1-24 0l5-3 4 4 4-6 4 5 4-4c-1-7-4-14-9-14Z" />,
};

/** One medal, or an empty slot for it when there's no grade yet. */
export function Medal({ kind, grade }) {
  const m = METAL[grade];
  return (
    <svg viewBox="0 0 64 64" className={`sim-medal ${grade ? `is-${grade}` : 'is-empty'}`} aria-hidden="true">
      {m ? (
        <>
          <circle cx="32" cy="34.5" r="28" fill={m.edge} />
          <circle cx="32" cy="31.5" r="28" fill={m.face} />
          <circle cx="32" cy="31.5" r="22" fill="none" stroke={m.edge} strokeOpacity="0.45" strokeWidth="2" />
          <path d="M12 24a21 21 0 0 1 14-12" fill="none" stroke={m.shine} strokeWidth="4" strokeLinecap="round" />
          <g fill={m.mark} stroke={m.mark} strokeWidth="0" transform="translate(0 -2)">
            {MARK[kind]}
          </g>
        </>
      ) : (
        <>
          <circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="6 6" opacity="0.5" />
          <g fill="currentColor" stroke="currentColor" strokeWidth="0" opacity="0.5" transform="translate(0 -2)">
            {MARK[kind]}
          </g>
        </>
      )}
    </svg>
  );
}

export function MedalTray({ won, flying }) {
  const list = MEDALS.map(({ id, name }) => `${name}: ${won[id]?.grade ?? 'not yet'}`).join(', ');
  return (
    <div className="sim-tray" role="img" aria-label={`Medals. ${list}`}>
      {MEDALS.map(({ id }) => (
        <span key={id} data-medal={id}>
          <Medal kind={id} grade={flying === id ? undefined : won[id]?.grade} />
        </span>
      ))}
    </div>
  );
}

const POP = 1500; // milliseconds from appearing to landing in the tray

/** A medal you just earned: it drops in big, waits a beat, then flies to its slot. */
export function MedalPop({ kind, medal, onLand }) {
  const box = useRef(null);
  const land = useRef(onLand);
  land.current = onLand;
  useEffect(() => {
    const el = box.current;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = still ? 600 : POP;
    const slot = document.querySelector(`[data-medal="${kind}"]`)?.getBoundingClientRect();
    const from = el.querySelector('svg').getBoundingClientRect();
    let move = 'none';
    if (slot?.width) {
      const dx = slot.left + slot.width / 2 - (from.left + from.width / 2);
      const dy = slot.top + slot.height / 2 - (from.top + from.height / 2);
      move = `translate(${dx}px, ${dy}px) scale(${slot.width / from.width})`;
    }
    const label = el.querySelector('p').animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.6 }, { opacity: 0, offset: 0.7 }, { opacity: 0 }], { duration, fill: 'both' });
    const fly = el.querySelector('svg').animate(
      still
        ? [{ opacity: 1 }, { opacity: 1 }]
        : [
            { transform: 'translateY(-60px) scale(0.2) rotate(-50deg)', opacity: 0, easing: 'cubic-bezier(0.2, 1.5, 0.4, 1)' },
            { transform: 'none', opacity: 1, offset: 0.26 },
            { transform: 'none', opacity: 1, offset: 0.64, easing: 'cubic-bezier(0.6, 0, 0.3, 1)' },
            { transform: move, opacity: 1 },
          ],
      { duration, fill: 'both' }
    );
    const timer = setTimeout(() => land.current(), duration);
    return () => {
      clearTimeout(timer);
      fly.cancel();
      label.cancel();
    };
  }, [kind]);
  return (
    <div className="sim-pop" ref={box} role="status">
      <Medal kind={kind} grade={medal.grade} />
      <p>
        <b>{medal.grade[0].toUpperCase() + medal.grade.slice(1)}!</b>
        <span>{medal.note}</span>
      </p>
    </div>
  );
}

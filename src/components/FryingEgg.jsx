import { forwardRef } from 'react';

// Top-down egg in a dark pan. The raw white (clear, glossy edge) sits under the
// cooked white (opaque); the hero fades the cooked layer in as the "heat" rises.
const WHITE_PATH =
  'M150 70 C 205 40 282 50 324 92 C 364 130 374 178 352 222 C 334 258 352 300 312 330 C 270 362 206 352 160 344 C 110 336 70 310 60 262 C 50 214 80 196 74 158 C 70 116 104 94 150 70 Z';

const FryingEgg = forwardRef(function FryingEgg(_props, ref) {
  return (
    <svg
      ref={ref}
      className="egg"
      viewBox="0 0 560 420"
      role="img"
      aria-label="An egg frying in a dark pan"
    >
      <defs>
        <radialGradient id="pan-fill" cx="42%" cy="38%" r="70%">
          <stop offset="0%" stopColor="#2B3544" />
          <stop offset="100%" stopColor="#141A23" />
        </radialGradient>
        <radialGradient id="yolk-fill" cx="40%" cy="34%" r="70%">
          <stop offset="0%" stopColor="#FFD66B" />
          <stop offset="55%" stopColor="#FFB21A" />
          <stop offset="100%" stopColor="#EE8F00" />
        </radialGradient>
        <filter id="cooked-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#000" floodOpacity="0.35" />
        </filter>
      </defs>

      {/* handle */}
      <path d="M372 262 L540 318 Q 556 324 552 338 Q 548 352 532 348 L362 296 Z" fill="#141A23" />
      {/* pan */}
      <circle cx="205" cy="205" r="198" fill="#10151D" />
      <circle cx="205" cy="205" r="184" fill="url(#pan-fill)" />

      {/* raw white: nearly clear, with a glossy rim */}
      <path className="egg-raw" d={WHITE_PATH} fill="rgba(255,255,255,0.09)" stroke="rgba(255,255,255,0.28)" strokeWidth="2" />
      {/* cooked white: faded in by the hero's scroll timeline */}
      <path className="egg-cooked" d={WHITE_PATH} fill="#FBFBF8" filter="url(#cooked-shadow)" opacity="0" />

      {/* yolk */}
      <circle cx="218" cy="196" r="60" fill="url(#yolk-fill)" />
      <ellipse cx="196" cy="172" rx="17" ry="10" fill="#FFFFFF" opacity="0.55" transform="rotate(-32 196 172)" />
    </svg>
  );
});

export default FryingEgg;

# Cooking pass

The original folder was read-only in this session. I worked on `codex/round-2` in `C:\Users\faiza\Documents\Codex\2026-12-19\read-codex-prompt-md-in-this\work\cook` starting at `f99bf57`. No push or merge. The original checkout is unchanged.

## What I saw

1. The lift made sense as a timing challenge. Repeating the same tap in the ice bath made those two steps feel interchangeable.
2. The old pour finished itself if I kept holding. Dropping an egg from high up and placing it carefully led to almost the same outcome.
3. Peeling had tangible pieces to pull away. Sliding the cooked egg apart felt less satisfying, and the flat yolks depended heavily on the verdict to explain the difference.
4. My first new pour cue earned silver even when I reacted immediately. I moved the cue into the gold window and slowed the last part of the stream. On a phone the fourth medal initially wrapped the header. The narrower tray and immediate reduced-motion awards fixed that.

## Changes by action

| Action | What changed | Main files under src/spikes |
| --- | --- | --- |
| Pour | Moving farther over the pot increases the tilt and flow. A partial pour can resume. The stream keeps landing after release. Gold is 98% to 102% of the line. Above 106% the pot spills. Assistance earns silver. | Jug.jsx, cooking.js, guide.js, Medal.jsx, medals.js, PotSpike.jsx, ../styles.css |
| Lower | A slotted steel spoon carries the egg. Hold over the center for the gentle release cue. A rushed drop makes a larger splash, rattles and marks the shell. | Eggs.jsx, Utensils.jsx |
| Chill | Trace one and a half turns either way. The ice shifts, bobs and clinks as the egg moves through it. The bath progresses to five model seconds past the center temperature peak. The pot lift alone sets the timing grade, with the existing requirement for the correct yolk. | Table.jsx, Eggs.jsx, Director.jsx, icebath.js, medals.js |
| Slice | Drag down from the center. The knife slows through the yolk and the egg compresses. A second stroke can finish a partial cut. Starting off center changes the relative size of the halves and the result caption. | Utensils.jsx, Eggs.jsx, Director.jsx, PotSpike.jsx |
| Reveal | Soft yolks drain onto the plate. Medium bulges and settles. Hard sheds crumbs. Overcooked keeps the green edge. Under-set whites slump and spread. The heat model still judges the egg. | Yolks.jsx, Eggs.jsx |
| Sound | Added ice ticks, a short rattle and blade friction. Varied the pitch of contact sounds. Kept mute and the existing medal chimes. | audio.js |

The existing thermal palette, lift bands, flame difficulty, three crack taps and peel scoring are unchanged. No lesson, dependency or recipe changes. New materials have no previous values. Steel uses `#dce9f1`, grips use `#ce251d` and `#d9271b`, and the raised yolks use `#ff9e00`, `#ff9700`, `#ffae23`, `#ffcf67` and `#eac472` from underdone to overcooked.

## Checks

* `npm run build` passed. Vite still warns about the large 3D bundle.
* `node --test tests/*.test.js` passed all 27 tests. Coverage includes grade boundaries, reversing direction, interrupted arcs, angle wrap, the heat peak and the four-medal title.
* Chrome with software WebGL, 1440 by 800. I captured the original steps across two runs, then played from the start through the result. The soft run finished at 6 minutes 21 seconds with gold for pour, flame and timing. I used peel help after manual taps and swipes. I also tested stopping short, resuming and overflowing, dropping quickly, and completing the cut in two strokes.
* At 375 by 812 I ran the full keyboard path with reduced motion and checked touch emulation for a fast drop, reverse stirring, an uneven cut and starting another egg. I adjusted the spoon and medal placement and repeated the touch test in the standalone file.
* The timed lift check at cook 340 recorded 0 black frames out of 304. I inspected all five cooked appearances with step shortcuts.
* A second mouse session in the offline build deliberately overflowed the jug and used high heat, then completed all three goals in one session. Soft took 5 minutes 43 seconds, medium 7 minutes 10 seconds and hard 9 minutes 57 seconds. Medium and hard both earned gold for timing. I used the flame and peel assists in this session.
* The standalone HTML bundles the game and fonts locally and opens directly on the egg game. Its AI Chef link restarts the demo. The source version retains the normal site navigation.

## Still worth improving

* The liquid is animated geometry. The two streams have similar shapes and the pools stop growing after the reveal. I would vary drainage with the cut position and give the streams a more natural taper.
* The hairline is subtle under steam. A rough landing is cosmetic and the egg remains playable. Small differences in final fill are normalized for the next step.
* I verified the audio event paths but did not judge loudness on speakers. Touch emulation does not establish how the game feels on real tablets. I would check finger coverage and the release window with first-time players on a school device.

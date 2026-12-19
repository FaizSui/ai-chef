# Boiled egg playtest and changes

## What I found

1. The biggest missed moment was in the ice. After seeing a center near 100°F, I got a cooling percentage and a result saying heat had not reached the middle. The model actually kept warming it. The one comparison that makes a soft egg surprising disappeared.
2. The jug and knob respond to my hand. After the drop I had to press Thermal, read the instructions and watch the graph for roughly 11 seconds of cooking plus transitions. The timer, graph, egg and probe competed for attention. The boil was another wait, but at least the flame and bubbles visibly changed.
3. On the first soft egg I could lift immediately. Grabbing stopped the clock and pulling straight up could put the egg back in the pot. Aiming off to the side felt disconnected from the temperature.
4. One tap opened the egg. On replay the old result briefly appeared while the next egg was still traveling. At small desktop widths the replay buttons spilled outside the panel. Deliberately missing soft at 135°F told me what happened but gave little help with the next attempt.

## What changed

- **Control time.** Hold the egg to run the simulation until the white sets. Let go to compare the warmer white with the cooler center. The graph is optional, the readings follow the egg and transitions are shorter. See src/spikes/guide.js, Director.jsx, Eggs.jsx, Probe.jsx, PotSpike.jsx, dims.js and src/styles.css.
- **Time the pull.** A moving mark, target band and chime signal the lift. Short pulls settle back. Time keeps running up to the full upward stroke. A helper button commits immediately. The band guides the player and the original model scores the egg. See guide.js, Eggs.jsx, Director.jsx and SCIENCE.md.
- **See carryover and open the egg.** Compare the center at lift with its live reading as the shell chills. Slide sideways on the plate to roll the two halves apart. A partial stroke stays open. The crack uses synthesized sound. See Eggs.jsx, audio.js, Probe.jsx, Director.jsx and guide.js.
- **Compare attempts.** Results show the actual egg, center at lift, peak and a specific retry tip on a miss. Each requested style keeps its latest winning time until reload. The previous result clears on replay. Added a burner helper and keyboard focus for each shot. See PotSpike.jsx, Stove.jsx, guide.js, src/styles.css, README.md and tests/egg-guide.test.js.

No heat model edits or new dependencies. The simulation still uses 90 seconds of ice. The times below are game observations, not food preparation advice.

## Tests

I used automated Chrome with WebGL, mouse drags, screenshots and visible text. Before editing I completed two runs from Start, including a deliberate late soft egg, and cooked medium and hard on replay. I revisited the affected steps between changes. After the changes I played through all three goals and missed soft again.

| Requested | Pot time | Center at lift | Peak center | Outcome |
| --- | --- | --- | --- | --- |
| Soft | 5:33 | 98°F | 125°F | Soft |
| Medium | 7:29 | 132°F | 151°F | Medium |
| Hard | 9:47 | 160°F | 172°F | Hard |
| Soft, intentionally late | 7:43 | 135°F | 154°F | Medium, too long |

- Tested pausing and resuming heat, a short pull followed by a full pull, a partial split and a second stroke, and retaining the three times after a miss. Checked 1440 × 800 and 375 × 812. Completed a keyboard-only run with reduced motion and a simulated touch run from the thermal watch step through opening.
- npm run build passed with the existing large chunk warning. A final full mouse run at 960 × 640 with Graph enabled produced a soft egg at 5:33. The timed boil check at 1440 × 800 reported 0 of 504 black frames using still=1, step=boil, heat=0.6 and timed=500.
- node --test tests/egg-guide.test.js passed all four tests. Checked both ends of each aiming band at 30, 60 and 120 updates per second plus early and late feedback.
- The original checkout was outside the writable workspace. I copied its clean codex/game-pass checkout at 159214b into writable storage and committed there. Vite started there, but localhost requests timed out. Playwright fulfilled the same localhost URLs directly from the built dist files. No push, branch switch or publication.

## Still worth testing

- Soft is a forgiving first win. A player can still follow the chime without understanding conduction. Next I would ask students to predict what the center will do in ice before showing the two readings, then see if they can explain the next egg.
- The boil and four-second ice bath are still observational. The opening abstracts cutting and peeling. The full graph can compete with the scene on short screens. The celebration briefly crosses the egg.
- I did not test on a physical phone, a school Chromebook, Safari, a screen reader or with students. I did not assess speaker loudness or verify GitHub Pages deployment. Check touch reach, sound and frame pacing on the demo laptop and a real phone.

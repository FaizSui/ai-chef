# Round 2 playtest

The workspace denied writes to C:\Users\faiza\Documents\ai-chef. The full working copy is C:\Users\faiza\Documents\Codex\2026-12-19\read-codex-prompt-md-in-this\work\round2. I copied the clean codex/round-2 checkout at e99a336 and kept that branch throughout. Nothing was pushed or merged.

## What I saw before editing

1. The egg lost the competition for attention just when its center mattered. In the step screenshots, the page went from teal to violet, the entire floor of the pot glowed yellow, and the flame and purple stove looked brighter than the yolk. At lift, a probe label could cover the dial. The green mark depended on both color and a very short reaction time.
2. Three taps in one spot cracked the egg. Quick mouse swipes across it could leave enough shell that my test fell back to Peel it for me after six strokes. The old code limited the work per frame, so a quick flick could do less than a slow drag over the same distance.
3. The ice bath started giving away the answer before I could make a prediction. In my deliberately late soft attempt, the middle went from 134°F to a peak of 153°F and came out medium. This is the comparison worth noticing.
4. The plate, discarded shells, flying medal, duplicate tray and large verdict all competed at the reveal. The timing grade arrived late enough to change the headline a second time.

## Color and legibility

| Element | Before | After |
| --- | --- | --- |
| Egg stops from 40°F to 212°F | #1d2496, #6f27bd, #cc367f, #ff8a2b, #ffe873 | #204982, #138bab, #ed7850, #ffb342, #fff2be |
| Thermal page and type shadow | #100a26, #3a1a63 | #082f39, #05262c |
| Active thermal switch | #8a2fb5, #cc367f, #ff8a2b gradient with white text and #5a1b4d shadow | #fbf1e0 with #12383d text and #b3a27f shadow |
| Spotlight | rgba(8,5,24,0.60) | rgba(3,31,37,0.54) |
| Ring track and needle outline | rgba(13,10,30,0.94), #0d0a1e | #09272e for both. White needle retained |
| Close, best, best hit, outside hit | #ff9d2e, #3dffa0, #d8ffe9, #d98a4b | #abd6e3, #ffb21a, #fff2be, #d39876 |

- src/spikes/thermal.js, Eggs.jsx, water.js, Peel.jsx and PotSpike.jsx share the ramp. The legend interpolates in linear light like the shader. Stop luminances rise from 0.067 to 0.215, 0.320, 0.539 and 0.885. Equipment previously used the full ramp. Its new linear RGB base blends (0.009, 0.036, 0.048) to (0.044, 0.158, 0.18), with 2.5% to 9% of the heat color added. Thermal flame tint went from (1, 0.95, 0.82) to (0.15, 0.12, 0.075). The legend explicitly describes the egg. See SCIENCE.md.
- Director.jsx, Probe.jsx, guide.js, medals.js, Eggs.jsx, PotSpike.jsx and src/styles.css give the ring a fixed top pointer, thick gold target, thinner silver arc, outlined needle and Early, Close, Gold or Late text. The probe steps aside during lift. The ring and medal use the same exact temperatures. No changes to band, near, speed, volume or the heat model.

## Three gameplay changes

- Peel.jsx queues strips by distance and releases them at short intervals. Three taps and two full strokes work. Short strokes accumulate. A bare patch targets the closest remaining shell. The plate still turns the egg.
- guide.js, dims.js, Eggs.jsx, PotSpike.jsx and src/styles.css pause before the first cooling calculation. Pick Hotter or Cooler. Both choices run the same 90 modeled seconds and show the measured rise. A wrong prediction never costs a medal.
- PotSpike.jsx, Peel.jsx and src/styles.css show one verdict with one labelled medal row and clear the plate for the result. Shell pieces remain through opening. Timing is scored immediately. The smaller celebration leaves the yolk visible. Hover or screen reader text retains medal details. README.md explains the controls and the optional &fps=1 display.

## Verification

- Used Playwright mouse events in headless Chrome with WebGL. Before edits, played twice from Start through the result, including a high flame, a deliberately late soft attempt and medium and hard replays. Captured and compared all nine steps, title and result. Vite started on port 5174 but the browser could not reach localhost. The browser used the same URL with Playwright serving the built dist files directly. I closed the dev server.
- The revised desktop run earned triple gold for soft. Medium and hard replays earned silver timing with gold flame and peel. All three times stayed visible.

| Goal | Pot time | Middle at lift | Highest middle temperature |
| --- | --- | --- | --- |
| Soft | 6:27 | 115°F | 138°F |
| Medium | 7:24 | 130°F | 150°F |
| Hard | 9:21 | 155°F | 169°F |

- Tested 1440 × 800 and 375 × 812. A reduced-motion keyboard run completed all nine steps with Enter. Emulated phone touch covered holding and releasing, a short pull, a late lift, peeling and opening. Tested repeated taps, two fast strokes, two strokes over the bare plate, a partial opening and a second stroke. A wrong prediction stayed paused for nearly five seconds, then showed 132°F rising to 151°F.
- Checked thermal water, stove, ice bowl, shell cracks, loose pieces and plate. The jug leaves before Thermal is available, so I checked its visibility in Jug.jsx and the normal pour screenshot. I did not see a thermal jug in gameplay.
- npm run build passed with the existing large chunk warning. node --test tests/*.test.js passed all 20 tests, including exact unrounded boundaries in tests/medals.test.js. Gold lasted 0.40, 0.35 and 0.30 seconds at 60 updates per second in tests/egg-guide.test.js. The requested still lift at cook=340 and timed=300 reported 0 of 304 frames black at 1440 × 800.

## What still needs a real playtest

- I did not test with students, a color-blind player, a screen reader, a physical phone or a school laptop. Browser timings here cannot establish performance on school hardware. I did not listen on classroom speakers or change the volume.
- A player can still follow the top marker without predicting the yolk. Ask a student why the middle warmed in ice, then ask when they would lift a second egg. Check whether they can explain the difference before adding more prompts.
- The plate is forgiving during peeling. Watch whether children discover that dragging beside the egg turns it. The result compresses spill and swipe details into hover text, which is less discoverable on touch.

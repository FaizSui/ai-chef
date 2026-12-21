# AI Chef

A browser game that teaches middle schoolers (about 6th grade) science while they cook. As students follow a recipe, the site explains the science behind each step, and small simulations let them experiment ("add 2 spoonfuls of baking soda, then vinegar... what happens?").

This is a prototype for Dr. Amin Alipour's research on AI and education at the University of Houston, built by Faizaan Syed.

**Live site:** https://faizsui.github.io/ai-chef/

## What's in it
Four recipes. Each one is a short step-by-step cook with a science tidbit at every step, a one-question quiz, and a lab (a small simulation) where students predict first, then experiment. Each recipe has 3 yolks to earn (cook it, get the quiz right, reach the lab's goal), for 12 in total. Progress is saved in the browser only: no accounts, no server.

| Recipe | Science idea | Lab | Lab goal |
|---|---|---|---|
| Fizzy fluffy pancakes | An acid and a base react and make carbon dioxide | [Fizz Lab](https://faizsui.github.io/ai-chef/?lab=fizz): mix baking soda and vinegar | Find a mix with nothing left over |
| Shake-it salad dressing | Emulsions: an emulsifier keeps oil droplets apart | [Shaker Lab](https://faizsui.github.io/ai-chef/?lab=shaker): shake a plain jar and your jar | Keep your jar mixed for 10 minutes |
| Perfect boiled eggs | Heat conducts from the outside in | [Egg Heat Lab](https://faizsui.github.io/ai-chef/?lab=egg-heat): cook an egg, see it cut open | Firm white, runny yolk |
| Brown-butter crispy rice treats | Water boils off at 212°F, then the Maillard reaction browns | [Butter Lab](https://faizsui.github.io/ai-chef/?lab=butter): brown butter with a live temperature graph | Nutty brown, not burnt |

The Egg Heat Lab solves real heat-conduction math. The other labs are simplified models tuned to show the right comparisons; [SCIENCE.md](SCIENCE.md) says which is which and lists sources.

**Demo tip:** "Clear my progress" at the bottom of every page resets all yolks in that browser.

## Built with
React + Vite, GSAP (ScrollTrigger) for scroll animation, Lenis for smooth scrolling, and [React Bits](https://reactbits.dev) components. The look is described in [DESIGN.md](DESIGN.md), and every science claim is checked in [SCIENCE.md](SCIENCE.md).

## Run it locally
You need Node.js 20 or newer. From this folder:

```
npm install
npm run dev
```

Then open http://localhost:5173/ai-chef/.

To test the reduced-motion version (for people who turn off animations in their system settings) without changing those settings, add `?motion=reduce` to the local URL, and `?motion=no` to switch back. This only works in `npm run dev`.

## Simulation quality tests
The rebuild's test scenes live at hidden URLs, for example `?spike=pot` (boiling pot). Options you can add:
- `&quality=low|medium|high` forces a quality level; otherwise it adapts to the device (add `&fps=1` for the FPS counter).
- `&heat=0.3` sets the starting heat.
- `&capture=8&every=6` steps the scene frame by frame and shows 8 frames side by side, plus how long each frame took to render. `&ramp=1` sweeps the heat from 0 to 1 across the frames.

- `&still=1` freezes one frame on the real page, headline included.
- `&timed=1500` checks that many frames for speed and for rendering failures (solid black frames).
- `&off=bloom,shadow,water` leaves out the listed pieces, to measure what each one costs.

- `&above=1` starts looking down into the pot.
- `&step=watch&cook=240` starts at any step (ids are in `guide.js`), with an egg that has already cooked 240 seconds.

**How it plays:** nine guided steps, from filling the pot to opening the egg. You pour from a jug, turn the knob on the stove itself and drag the eggs. Each step shows one exact instruction, highlights the thing to use, and moves on when you have done it, with the camera flying to the next shot. Instructions are on a recipe board at the side. The boiling step is the first lab step: a magnifying glass shows the water molecules, and the student guesses how hot the water gets on High, then tests it. `TEACHING.md` lists the concept for every step. Hold the thermal egg to run time and release to inspect it. Tap the egg to take it out when the marker on the bar hits gold. Light blue is close. In the ice, slide the egg around and tap it again when the middle stops warming (that bar counts toward the Timing medal too), then tap three times, swipe off the shell and slide the halves apart. The Graph button brings back the full plot. The soft egg shows a gold zone for taking it out. Medium and hard hide it, and afterward one half turns over to show the egg if it had stopped cooking when it left the pot (see `TEACHING.md`). Add `&goal=fudgy` or `&goal=hard` to test those orders. Keyboard players can press Enter on each focused action. At the end you can cook another egg soft, medium or hard. Winning times last until you reload. Run `node --test tests/egg-guide.test.js` to check the targets against the heat model.

- `guide.js`: the script. Every step's words, what finishes it, its camera shot and how fast egg time runs. Edit this to change the lesson.
- `Director.jsx`: the camera moves and the drag arrow. `Table.jsx`: the ice bath and plate.
- `PotSpike.jsx`: the page and 3D pot. `Monitor.jsx`: the live graph.
- `boil.js`: how the pot answers the burner, and the keep-it-gentle game. `tests/boil.test.js` plays it with quick, slow and careless hands.
- `medals.js`: the rules for the Flame, Timing and Peel medals. `Medal.jsx`: how they look and fly into the tray.
- `Peel.jsx`: cracking and peeling. The shell is split into jagged cells; a tap cracks the ones near it, a swipe sends them flying.
- `Jug.jsx`: the jug and the stream. `jugwater.js`: how high the water stands in it at any tilt. `Stove.jsx`: the stove, its knob and the thermometer.
- `Eggs.jsx`: picking up, cooking and opening eggs. `water.js`: the water. `GlassPot.jsx`: the see-through pot.
- `thermal.js`: gives every material a temperature and its thermal color. `Probe.jsx`: the crosshair that reads temperatures.
- Type: Lilita One for anything loud, Gabarito for small text (both open source, SIL Open Font License).
- `audio.js`: all sound, made from noise and sine waves. No audio files.

The way objects push water aside is adapted from [threejs-water](https://github.com/jeantimex/threejs-water) (MIT, © 2011 Evan Wallace, © 2026 Yong Su).

The pot sits directly on the web page: the 3D canvas is see-through and the headline is ordinary text behind it. `src/spikes/pageStage.jsx` has the shared parts (lights, page shadow, transparency) for the other recipes to reuse. Everything is drawn in code, with no models, photos or textures to download. An earlier version set in a full kitchen is in git history at commit 28469c5.

## Code map
- `src/data/`: all recipe text (`recipes.js`) and each lab's model (`fizz.js`, `shaker.js`, `eggheat.js`, `butter.js`). Content changes go here.
- `src/components/`: pages and labs (`RecipePage`, `FizzLab`, `ShakerLab`, `EggHeatLab`, `ButterLab`, `Hero`).
- `src/lib/`: routing (`?recipe=` and `?lab=` in the URL), saved progress, yolks and smooth scrolling.

## Deploy
Every push to `main` runs a GitHub Action ([.github/workflows/deploy.yml](.github/workflows/deploy.yml)). It builds the site and publishes it to GitHub Pages.

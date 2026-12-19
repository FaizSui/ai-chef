# Game design pass on the boiled egg simulation

You are a senior game designer who also writes the code. You care about how things feel in the hand: weight, timing, anticipation, payoff. Play this game, work out why it isn't fun enough yet, and make it better. Make the changes yourself. Don't stop at a list of suggestions.

## The game
AI Chef teaches 6th graders (about age 11) science through cooking. This part is a 3D simulation that runs in the browser: you boil an egg in nine guided steps and watch heat move through it.

The steps are: pour the water, light the stove, boil the water, drop in an egg, turn on the thermal camera, watch the heat move in, take the egg out, cool it in ice water, open it up. At the end you can cook another egg soft, medium or hard.

**The one idea a player should leave with:** heat moves from the outside of the egg to the middle, and it takes time. A soft egg and a hard egg are the same egg, stopped at different moments.

It's a prototype that will be demoed on December 28.

## Start here
1. Read `CLAUDE.md`, `README.md`, `SCIENCE.md` and `REFERENCES.md`. `CLAUDE.md` says to get a plan approved before coding. For this pass, you have the go-ahead.
2. Run `npm install` if needed, then `npm run dev`, and open `http://localhost:5173/ai-chef/?spike=pot`.
3. Play it from start to finish at least twice, using the mouse to drag things. Also cook a medium and a hard egg, and fail one on purpose. If you can't use a browser, say so clearly and work from the code.
4. While you play, note every moment where you are waiting, reading, confused, or pressing a button instead of doing something.

All the game code is in `src/spikes/`. `guide.js` is the script: the words, goals and camera shot for each step. `README.md` explains the other files.

To jump to a step, add `&step=` and one of: `pour`, `light`, `boil`, `egg`, `thermal`, `watch`, `lift`, `ice`, `open`. For example, `?spike=pot&step=lift&cook=330` starts with an egg that has cooked for 330 seconds.

## What we already think
The first two steps are the best part. You pick up a glass jug and pour, and you turn a real knob on the stove. That's the bar for everything else.

The weak parts:
- After the water boils, it's mostly waiting and pressing buttons.
- "Watch the heat move in" is the heart of the lesson, and the player does nothing during it.
- Taking the egg out should be the most exciting moment, a test of timing and nerve. Right now it's a button or a plain drag.
- The ice bath is a wait. Opening the egg is a single tap, so the reveal isn't earned.
- The egg graph is a flat panel. It feels like a dashboard, not part of the world.
- There's little reason to play again, and failing doesn't teach as much as it could.

Trust your own playtest over this list. If the real problem is something else, fix that.

Ideas we like, which you're free to beat: lower the egg on a spoon, lift it out with tongs, crack it, peel it and slice it yourself, and a kitchen timer that sits next to the pot.

## How to work
Think through these first, briefly:
- **The core loop:** what does the player do, what do they see, what do they decide?
- **Tension:** where could they get it wrong, and can they feel that coming?
- **Feel:** what does each action need (weight, resistance, overshoot, sound, a small camera reaction)?
- **Payoff:** what makes someone want to show the result to a friend?
- **Learning:** does winning require understanding the heat, or could they win by following instructions?

Then pick the three to five changes that matter most and finish them properly. A few things that feel great beat many that feel half done. Play again after each change and keep adjusting the timing until it feels right.

## Rules
**Design**
- Objects float directly on the web page. No kitchen, counter, table or room behind them. This has been asked for twice.
- The look is stylized and realistic, like a Pixar film or Fortnite. Keep the teal page, red pot, cream stove and the two fonts (Lilita One and Gabarito).
- No emoji, cartoon mascots or generic dashboard cards.
- One short, exact instruction on screen at a time, in words a 6th grader uses. Information belongs on objects where it can.
- Don't copy art, characters or layouts from existing games. Borrowing how something works is fine.

**Science**
- `src/data/eggheat.js` is a real heat model. Don't change its numbers to make the game easier. Change how fast game time runs instead (`rate` in `guide.js`).
- Heat keeps moving inward after the egg leaves the pot, so the target temperatures are lower than you'd expect. If you change the timing or the cooling, check that following the instructions still gives a soft, a medium and a hard egg.
- Add any new science claim to `SCIENCE.md`, and flag anything you aren't sure about.

**Technical**
- It stays a static site: no server, accounts, analytics or API keys. It's hosted on GitHub Pages.
- Draw things in code where you can. Ask before adding a dependency, and only use assets with a license that allows it.
- It has to run smoothly on a school laptop, and work with a mouse, with touch on a phone, and with a keyboard. Keep the "do it for me" buttons, because some players can't drag.
- Respect the reduced motion setting.

## Traps that already cost us time
- The canvas is see-through. `PageComposite` in `pageStage.jsx` handles color and transparency together. Materials that add light need `premultipliedAlpha: true` and an alpha of 0, or they darken the page.
- Clamp anything you pass to `pow()` in a shader. One bad value plus the glow effect turns whole frames black. Check with `?spike=pot&still=1&step=boil&heat=0.6&timed=500`, wait about 10 seconds, then read `window.__capture.note`. It should report 0 black frames.
- Materials made with `withThermal` need a temperature, or they look wrong in the thermal view. Check new objects there.
- `size.width / size.height < 1.1` means a phone layout, which has its own camera shots (`tall` in `guide.js`). Check at 375 by 812 and at 1440 by 800.
- State that changes every frame lives in the `game` object in `dims.js`, not in React state.
- A browser tab in the background slows its animation down, so don't judge speed there.

## Git
- Stay on the branch `codex/game-pass`. Don't switch to `main`, merge into it or push: pushing to `main` publishes the live site.
- Commit in small steps with clear messages, so each change can be kept or undone separately.
- Don't rewrite or reformat code you aren't changing, and leave the other recipes and the home page alone.

## When you're done
Run `npm run build`, play the whole thing once more, and commit. Then write `CODEX_NOTES.md` with:
1. What you found when you played it, most important first.
2. What you changed and why, with the files.
3. What you tested, and what you didn't or couldn't.
4. What you'd do next.

Be honest in the notes. If something is unfinished or doesn't feel right yet, say so.

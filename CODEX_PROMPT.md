# Round 2: make the boiled egg game look and feel finished

You are an art director and senior game designer who also writes the code. Last round was about making the game fun, and it worked: your pull, the carryover in the ice and the replay loop are all still in. This round is about taste. Make it look and feel like one finished, good-looking game, then make the changes yourself. Don't stop at a list of suggestions.

## The game now
AI Chef teaches 6th graders (about age 11) science through cooking. This is a 3D browser game in nine steps:

1. **pour**: drag a glass jug over the pot and fill it to the line.
2. **boil**: turn the stove knob. High heats fastest but boils over. Hold a gentle boil.
3. **egg**: drop an egg in.
4. **thermal**: turn on the thermal camera.
5. **watch**: hold the egg to run time until the white sets.
6. **lift**: a timing ring. The needle is the real temperature of the middle. Pull up in the green.
7. **ice**: see the middle keep warming while the shell chills.
8. **peel**: three taps crack the shell, then swipe it off in pieces.
9. **open**: slide the halves apart.

Then a result screen with three medals (Flame, Timing, Peel), and you can cook another egg soft, medium or hard.

**The one idea to leave with:** heat moves from the outside of the egg to the middle, and it takes time.

It will be demoed on December 28.

## Start here
1. Read `CLAUDE.md`, `README.md`, `SCIENCE.md` and `REFERENCES.md`. `CLAUDE.md` says to get a plan approved before coding. For this pass, you have the go-ahead.
2. Run `npm install` if needed, then `npm run dev`, and open `/ai-chef/?spike=pot` on the address it prints. The port may not be 5173.
3. Play the whole thing at least twice with the mouse. Cook a medium and a hard egg. Do one run badly on purpose. If you can't use a browser, say so clearly and work from the code.
4. Take a screenshot of every step and look at them side by side, as an art director would. Where does it stop looking like one game?

To jump to a step, add `&step=` and its name. For example, `?spike=pot&step=watch&cook=300` puts you just before the timing ring.

## The main job: color
The creator doesn't like the colors at the timing ring, and is right. This is the most important thing to fix.

- The thermal view is loud. Purple, orange and bright yellow cover everything, so nothing stands out and the neon green clashes.
- The stove turns into a big purple shape that competes with the egg.
- The normal view (teal page, red pot, cream stove) looks good. The thermal view looks like a different game.

Make the egg the hero of the thermal view. One idea is to let only the egg show the full range of heat colors, and keep the pot, stove and background dark and quiet. You're free to beat that. Choose new colors for the thermal scale and the ring that look good together and belong with the rest of the game.

Whatever you choose:
- Hotter must always read as hotter at a glance, and the legend has to match what's on screen. The scale is `HEAT_STOPS` in `thermal.js`, and it's used in the shaders, the egg's cut face and the legend.
- Good, close and missed have to be clear to someone who is color-blind, so don't rely on red against green alone.
- White text and the needle have to stay readable on top of it.

## After that
Pick two or three more things from your own playtest. These are our guesses:
- The thermal step is one button press. Could the switch feel like a moment?
- The ice step is mostly waiting, though it holds the most surprising fact. Could the player guess first whether the middle will get hotter or cooler, then find out?
- The result screen is busy: a headline, a card, medals, a tray and egg buttons.
- Sounds are all synthesized, and no one has tuned them with a careful ear.

A few things finished properly beat many half done.

## What we've learned from the creator
These came from real playtests. Don't undo them.
- **No background.** Objects float directly on the web page. No kitchen, counter or room. This has been asked for several times.
- **Nothing slow.** Peeling took ten taps and eight swipes once, and it was "bad, it takes too long." Now it's three taps and about two swipes.
- **Never stuck.** Every input has to make progress. Test by playing badly: tap one spot over and over, swipe at nothing, let go halfway.
- **No text flashing.** Old words fade out, the camera moves, new words fade in, once. See `travel` in `PotSpike.jsx`.
- **No camera move between turning the knob and the water heating.** It's one step and one view.
- **Timing should be hard.** Gold is 0.3 to 0.4 seconds on purpose. Silver stays reachable for a 6th grader.
- **Keep the volume down.** It was too loud at first. See `VOLUME` in `audio.js`.
- **It shouldn't look AI-made.** No emoji, mascots, gradient cards or dashboard panels.

## Rules
- Keep the look: stylized and realistic, like a Pixar film or Fortnite. Keep the teal page, red pot, cream stove, and the fonts Lilita One and Gabarito.
- Don't change the numbers in `src/data/eggheat.js`. If you change `band`, `near` or `speed` in `guide.js`, every temperature shown as green or orange must still give the right yolk. The tests check this.
- Some mini-games were inspired by Cooking Mama. Don't move closer to it. No art, characters, names or layouts from any existing game.
- Add new science claims to `SCIENCE.md` and flag anything you aren't sure about.
- It stays a static site with no server, accounts, analytics or API keys. Ask before adding a dependency.
- It has to run smoothly on a school laptop and work with a mouse, touch and a keyboard. Keep the "for me" buttons and respect reduced motion.

## Traps that already cost us time
- The canvas is see-through. Materials that add light need `premultipliedAlpha: true` and an alpha of 0. See `PageComposite` in `pageStage.jsx`.
- Clamp anything passed to `pow()` in a shader, or whole frames can turn black. To check, open `?spike=pot&still=1&step=lift&cook=340&timed=300`, wait about 10 seconds, and read `window.__capture.note`. It should say 0 black frames.
- Materials made with `withThermal` each have their own temperature. Check every object in the thermal view, including the jug, shell pieces and plate.
- After many quick saves, the dev server sometimes keeps serving an old copy of a file. If a change seems to do nothing, save that file again.
- A hidden or covered browser tab runs at about 1 frame a second. Don't judge speed or timing there.
- Phones have their own camera shots (`tall` in `guide.js`). Check 375 by 812 and 1440 by 800.

## Git
- Work on the branch `codex/round-2`, in this folder. If you can't write here, say so at the top of your notes and give the full path of your copy.
- Don't switch to `main`, merge into it or push. Pushing to `main` publishes the live site.
- Commit in small steps, and keep color changes in their own commits, so each one can be kept or undone separately.
- Leave the home page and the other recipes alone, and don't reformat code you aren't changing.
- Close any dev server you started when you finish.

## When you're done
Run `npm run build` and `node --test tests/*.test.js`, play it once more, and commit. Then replace `CODEX_NOTES.md` with:
1. What you saw when you played it, most important first.
2. What you changed and why, with the files. For colors, list the old and new values.
3. What you tested, and what you didn't or couldn't.
4. What still isn't right, and what you'd do next.

Be honest in the notes. If something is unfinished or you're not sure it looks better, say so.

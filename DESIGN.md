# AI Chef design direction

**Reference:** [matchayama.com](https://matchayama.com) (Faizaan's pick, Dec 15, 2026). We take its *qualities*, not its brand: calm space, one loud object per screen, a single accent color, physical scroll motion (GSAP ScrollTrigger + Lenis). We copy none of its fonts, colors, copy or photos.

**Subject, audience, job:** a kitchen that is also a science lab. It's for 6th graders (and the teachers and researchers showing it to them). Its job is to get a kid to cook a real recipe and notice the science happening in the pan.

## Tokens
| Name | Hex | Use |
|---|---|---|
| Bench | `#ECEEEA` | Page background: a cool steel or lab-bench gray, deliberately not cream |
| Ink | `#1A2230` | Text and the cast-iron pan: deep blue-black, not a tinted #111 |
| Slate | `#5B6470` | Secondary text (passes contrast on Bench) |
| Yolk | `#FFB21A` | The only accent: buttons, the yolk, active states. It is a fill only and never a text color on Bench |
| Albumen | `#FBFBF8` | Cooked-egg white, and surfaces that need to read as "paper" |

**Type:** one family, **Bricolage Grotesque** (variable: weight 200–800, width 75–100, optical size). Headlines are ExtraBold at a narrow width with tight tracking, and the type itself is the shape. Body text uses regular weight and full width at 18px with a 1.5 line height and lines under 70 characters. Sentence case everywhere. No ALL-CAPS labels, no eyebrows, no single-word color or italic accents, no `→` on buttons.

## Layout
```
desktop hero (pinned while you scroll = heat)
+-----------------------------------------------------------+
| AI Chef                                  Recipes   About   |
|                                                            |
| What's really         |        .-----------.               |
| happening in          |      /   egg in a    \=====handle  |
| the pan?              |     |   dark pan    |              |
|                       |      \             /               |
| one-line sub          |        '-----------'     145°F     |
| [Start cooking]       |   caption changes as it heats      |
+-----------------------------------------------------------+
recipes: a plain list of rows (name / what you'll see / subject), divided by hairlines
about: two short paragraphs
```
Left-aligned text. On a phone, the headline sits on top with the pan below and the readout on the pan.

## Principles
- **The one bold thing is the egg.** Scrolling through the hero *turns up the heat*: the readout climbs and the clear egg white turns solid white, with captions explaining why. The motion *is* the science. Everything else on the page stays quiet.
- **One orchestrated motion moment:** the headline rises in on load (React Bits SplitText), then the scroll-driven cooking. No fade-up on every section and no hover wiggles.
- Lenis smooth scrolling everywhere. If someone's device asks for reduced motion: no pin, no smooth scroll, and the egg is shown cooked with all captions visible.
- Game elements (stars, quizzes, labs) come later and get the same quiet styling.

## Changes after the frontend-design skill review (Dec 15)
The first draft used a warm cream background with a tomato accent, which is the most common "AI-generated" look. It's now bench gray with a yolk-yellow accent, because yolk comes from the subject (eggs, butter, pancakes). The draft also had two type families plus floating cut-out photos. It now uses one family, and the hero object demonstrates the science instead of decorating.

# AI Chef

A browser game that teaches middle schoolers (about 6th grade) science while they cook. As students follow a recipe, the site explains the science behind each step, and small simulations let them experiment ("add 2 spoonfuls of baking soda, then vinegar... what happens?").

This is a prototype for Dr. Amin Alipour's research on AI and education at the University of Houston, built by Faizaan Syed.

**Live site:** https://faizsui.github.io/ai-chef/

## Planned levels
| Recipe | Science idea | Lab |
|---|---|---|
| Fizzy Fluffy Pancakes | Baking soda + acid make carbon dioxide gas | Fizz Lab |
| Shake-It Salad Dressing | Emulsions: oil and water don't mix | Shaker Lab |
| Perfect Boiled Eggs | Heat moves from outside to inside | Egg Heat Lab (stretch) |
| Brown-Butter Crispy Rice Treats | Browning (Maillard) reactions | (tidbits) |

## Built with
React + Vite, GSAP (ScrollTrigger) for scroll animation, Lenis for smooth scrolling, and [React Bits](https://reactbits.dev) components. The look is described in [DESIGN.md](DESIGN.md), and every science claim is checked in [SCIENCE.md](SCIENCE.md).

## Run it locally
You need Node.js 20 or newer. From this folder:

```
npm install
npm run dev
```

Then open http://localhost:5173/ai-chef/.

## Deploy
Every push to `main` runs a GitHub Action ([.github/workflows/deploy.yml](.github/workflows/deploy.yml)). It builds the site and publishes it to GitHub Pages.

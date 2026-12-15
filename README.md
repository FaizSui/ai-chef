# AI Chef

A browser game that teaches middle schoolers (about 6th grade) science while they cook. As students follow a recipe, a chef mascot explains the science behind each step, and small simulations let them experiment ("add 2 spoonfuls of baking soda, then vinegar... what happens?").

This is a prototype for Dr. Amin Alipour's research on AI and education at the University of Houston, built by Faizaan Syed.

**Live site:** https://faizsui.github.io/ai-chef/

## Planned levels
| Recipe | Science idea | Lab |
|---|---|---|
| Fizzy Fluffy Pancakes | Baking soda + acid make carbon dioxide gas | Fizz Lab |
| Shake-It Salad Dressing | Emulsions: oil and water don't mix | Shaker Lab |
| Perfect Boiled Eggs | Heat moves from outside to inside | Egg Heat Lab (stretch) |
| Brown-Butter Crispy Rice Treats | Browning (Maillard) reactions | (tidbits) |

## Run it locally
The site is plain HTML, CSS and JavaScript with no build step. From this folder:

```
python -m http.server
```

Then open http://localhost:8000.

## Deploy
GitHub Pages serves the `main` branch as-is, so every push to `main` updates the live site.

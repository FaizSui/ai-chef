# Reference board: the quality bar

Collected Dec 17, 2026. These set the bar for the AI Chef rebuild. Every scene we make gets compared side by side with the reference it's based on.

**How to use this:** open each link on your laptop *and* your phone. For each one, note two things: does it feel like the quality we want, and does it run smoothly on your hardware? Then pick your favorites in each section.

License key: **MIT** = we can reuse the code, with credit. **No license** = we can study how it works, but can't copy the code.

---

## 1. Overall feel: what a "game, not a website" looks like

These are about mood, polish and how they feel to play, not about cooking.

| Reference | What to look at |
|---|---|
| [Messenger by Abeto](https://messenger.abeto.co/) | A cozy, stylized 3D browser game built with three.js that runs on phones. Soft lighting, a limited palette, and everything reacts when you touch it. Probably the closest feel to what a 6th grader would love. |
| [Coastal World](https://coastalworld.com/) | Awwwards Site of the Month (Aug 2022). A 3D world with quests and collectibles, the same idea as our yolks done at full polish. |
| [Bruno Simon's portfolio](https://bruno-simon.com/) | A famous three.js site you drive around in a toy car. Physics on everything, playful and tactile. A good bar for interactions that feel good. |
| [PhET: Reactants, Products and Leftovers](https://phet.colorado.edu/en/simulations/reactants-products-and-leftovers) | The education baseline. It teaches the same idea as our Fizz Lab (leftover reactants). Strong teaching design, plain visuals. **We should teach at least this well and look far better.** |

## 2. Glass and liquid (pancake fizz glass, dressing jar)

| Reference | What to look at | Reuse |
|---|---|---|
| [WebGL Water by Evan Wallace](https://madebyevan.com/webgl-water/) | The classic: a pool with refraction, reflections and caustics (the light patterns on the bottom). Drag on the water to make ripples. | No license (study only) |
| [three.js: physical transmission](https://threejs.org/examples/webgl_materials_physical_transmission.html) | Built-in three.js glass that bends light. This is the base material our glass and jar would use. | MIT |
| [drei MeshTransmissionMaterial](https://drei.docs.pmnd.rs/shaders/mesh-transmission-material) | A richer glass/jelly material for React Three Fiber: thickness, color tint, blur. The likely choice for the jar and glass. | MIT |

## 3. Droplets that merge (dressing: oil droplets coming back together)

| Reference | What to look at | Reuse |
|---|---|---|
| [Codrops: Interactive Bubble Metaballs](https://tympanus.net/Tutorials/InteractiveBubbleMetaballs/) ([tutorial](https://tympanus.net/codrops/2025/06/09/how-to-create-interactive-droplet-like-metaballs-with-three-js-and-glsl/)) | Glossy droplets that stretch and fuse as you move the mouse. This is what oil droplets merging in the dressing could look like. | No license (study only) |
| [three.js: marching cubes](https://threejs.org/examples/webgl_marchingcubes.html) | Blobs that melt into each other in real 3D, with a choice of materials. Can sit inside a jar. | MIT |

## 4. Real fluid (brown butter swirling in the pan)

| Reference | What to look at | Reuse |
|---|---|---|
| [WebGL Fluid Simulation by Pavel Dobryakov](https://paveldogreat.github.io/WebGL-Fluid-Simulation/) | Drag to swirl glowing fluid. Real fluid physics (Navier-Stokes) on the GPU, and it runs on phones. 17k stars. Imagine it in butter colors, pushed around by a spoon. | MIT |
| [WebGPU-Ocean](https://webgpu-ocean.netlify.app/) ([code](https://github.com/matsuoka-601/WebGPU-Ocean)) | 100,000 real water particles sloshing in a box, rendered as smooth liquid. Stunning for pouring and shaking. **Risk:** needs WebGPU, which may not run on every school laptop. | MIT |
| [three.js: GPGPU water](https://threejs.org/examples/webgl_gpgpu_water.html) | Water surface physics computed on the GPU, ripples you make with the mouse. A cheaper, very compatible way to get liquid surfaces. | MIT |

## 5. Heat, steam and bubbles (eggs in the pot, pancake bubbles)

| Reference | What to look at | Reuse |
|---|---|---|
| [Ramen Pot Mastery](https://ramen-pot.vercel.app/) | A pot on a flame with real-time fire and steam shaders. The closest thing to our boiling-egg pot. | Check before reusing |
| [three.js GPUComputationRenderer](https://threejs.org/docs/pages/GPUComputationRenderer.html) | The tool for running heat spreading on the GPU, so the egg cross-section can glow as heat moves inward. Our heat math already exists; this makes it look good. | MIT |

---

## The stack these point to

- **[three.js](https://github.com/mrdoob/three.js)** (MIT) with **[React Three Fiber](https://github.com/pmndrs/react-three-fiber)** and **[drei](https://github.com/pmndrs/drei)** (MIT): 3D scenes, glass, lighting.
- **[@react-three/rapier](https://github.com/pmndrs/react-three-rapier)** (Apache-2.0): physics for pouring, shaking and collisions.
- **[pmndrs/postprocessing](https://github.com/pmndrs/postprocessing)** (Zlib): bloom, depth of field, color grading.
- **[WebGL Fluid Simulation](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation)** (MIT): the butter.
- Optional, only if it runs on school hardware: **[WebGPU-Ocean](https://github.com/matsuoka-601/WebGPU-Ocean)** (MIT) for real particle liquid.

## Open questions to settle by testing, not guessing

1. **School laptops.** Which of these run smoothly on a cheap Chromebook? That decides whether WebGPU-Ocean is allowed or whether we stay on WebGL.
2. **Stylized or realistic?** Messenger is soft and stylized; WebGL Water and WebGPU-Ocean are realistic. Mixing the two usually looks wrong, so we pick one.

## Guided simulation references (Dec 18)
We borrow how these work, not their art, characters or layouts.

| Reference | What it does better than our egg page |
|---|---|
| [What happens when you give blood?](https://blood-donation.com/) (three.js, in the browser) | Guides you through a real process in one continuous modeled place. One short card at a time, five dots for progress, no other panels. Its maker says most of the time went into modeling the scene. |
| [KuloNiku: Bowl Up!](https://store.steampowered.com/app/3357960/KuloNiku_Bowl_Up/) (PC game) | Cooking by hand at a close-up station: knife, ladle, pan, torch. The counter fills the screen with props, and a cooking meter sits right above the food. |
| [Venba](https://store.steampowered.com/app/1491670/Venba/) (PC game) | Top-down cooking with every ingredient laid out around the pot, and almost no interface. |
| [Messenger](https://messenger.abeto.co/) (three.js, in the browser) | One strong art style applied to everything, down to the buttons. |

What ours lacks: things to do with your hands, props and a surface, and information shown on objects instead of in panels.

## Cooking games for kids (Dec 19)
Same rule: borrow how it plays, never the art, characters, names or layouts.

| Reference | What we saw |
|---|---|
| [Cooking Mama, boiled egg recipe](https://www.youtube.com/watch?v=0O09ROu-tnQ) (Nintendo DS) | Three mini-games. *Measure and add:* fill the pot to the line before a clock runs out. *Boil the eggs:* instructions such as Low and Medium slide along a track, and you set the flame as each one arrives. *Peel the eggs:* the shell is cracked into pieces that you take off, three eggs in a row. Ends with points and a gold medal. |
| [Cooking Mama: Let's Cook!](https://apps.apple.com/us/app/cooking-mama-lets-cook/id987360477) (phone) | Tight close-up on one tool at a time, with a hand in the shot and a big two-word title for each step. |
| [typical ramen](https://www.roblox.com/games/119534579319519/typical-ramen) (Roblox, 28 million visits) | You see your own hands holding the bowl. Calm, with badges for how many bowls you've made. |
| [Egg Meister](https://play.date/games/egg-meister/) (Playdate) | An egg timer that asks for the egg's weight, its temperature and your altitude, and gives you a mini-game while you wait. |

What to take: boiling is something you *do*, peeling is its own mini-game, every step can go well or badly, and each step gets its own grade.

## Teaching layout
- [PhET States of Matter: Basics](https://phet.colorado.edu/en/simulations/states-of-matter-basics) (University of Colorado Boulder): one cut-open container, molecules inside, a thermometer on top and the heat control right below. The boiling step follows this layout with our own art and code.

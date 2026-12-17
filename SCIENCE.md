# Science check

Every science claim on the site, with how sure we are. Items marked **Check** need a source verified before the Dec 28 demo.

## Hero: frying an egg
| Claim on the site | Status | Notes |
|---|---|---|
| Raw egg white is mostly water, with proteins curled up into tiny balls. | OK | Egg white is about 90% water and 10% protein. Its main proteins (such as ovalbumin) are folded, globular proteins. |
| Light passes right through raw egg white. | OK | It is clear and colorless. |
| Around 140°F, heat makes the proteins unfold and tangle together, and the white turns cloudy. | **Check** | Some white proteins (ovotransferrin) start to set at about 140–145°F (60–63°C). Sources vary by a few degrees, so the site says "around." |
| By about 180°F the tangled proteins form a solid net and block light. | **Check** | Ovalbumin, the main white protein, sets near 176–180°F (80°C). "Blocks light" simplifies light scattering by protein clumps, which is fine for 6th grade. |
| The yolk is not described in the hero. | — | The yolk sets at a different temperature (about 150–160°F). It is left out on purpose to avoid a wrong impression from one "egg temperature." |

## Recipe teasers (home page)
| Claim | Status | Notes |
|---|---|---|
| Baking soda + buttermilk make carbon dioxide bubbles. | OK | Sodium bicarbonate reacts with the lactic acid in buttermilk to make CO₂. |
| Mustard keeps oil in tiny droplets. | OK | Mustard is a common emulsifier for vinaigrettes. Its seed coat has mucilage that stabilizes the droplets. |
| Heat moves from the outside in, so the yolk cooks last. | OK | Conduction. The yolk is in the center. |
| Butter sizzles until its water is gone, then milk solids brown and smell nutty. | OK, wording to watch | It is mostly Maillard browning (milk proteins and sugars), with some caramelization. |

## Recipe: Fizzy fluffy pancakes
| Claim | Status | Notes |
|---|---|---|
| Baking soda is a base, and it needs water and an acid to react. | OK | Sodium bicarbonate. It also breaks down with heat alone, but slowly; we leave that out. |
| Buttermilk contains lactic acid, made by bacteria from milk sugar. | OK | Cultured buttermilk (what stores sell) is fermented by lactic acid bacteria. |
| Mixing the two bowls makes CO₂ right away; acid + baking soda → CO₂ + water + a salt. | OK | The salt here is sodium lactate. |
| Over-stirring makes pancakes tough. | OK | It develops gluten. The site says "stretchy" instead of "gluten." |
| Resting thickens the batter (flour absorbs liquid); "viscous" = flows slowly. | OK | |
| Baking soda reacts fast, so old batter loses its fizz. | OK, simplified | Soda-only batters lose lift if they sit a long time; cooking within about 15 minutes is the usual advice. |
| A water drop that sizzles away means the pan is above 212°F. | OK | Boiling point of water at sea level. |
| Hot gas expands, so the bubbles rise and pop. | OK, simplified | Steam from the batter's water also helps. Left out for simplicity. |
| Egg and flour set around the bubbles and lock in fluffiness. | OK | Egg proteins coagulate and starch gelatinizes. |
| Browning = Maillard reaction; proteins + sugars make "hundreds" of flavor molecules. | OK | Hundreds of compounds are commonly cited. Needs a hot, dry surface. |
| Warm syrup is less viscous. | OK | Viscosity of sugar syrups drops sharply with temperature. |

## Fizz Lab
| Claim | Status | Notes |
|---|---|---|
| About 4 tablespoons (¼ cup) of vinegar use up 1 teaspoon of baking soda. | OK, rounded | 1 tsp baking soda ≈ 4.6 g ≈ 0.055 mol NaHCO₃. 5% vinegar ≈ 0.83 mol/L acetic acid, so 0.055 mol needs ≈ 66 mL ≈ 4½ tbsp. Rounded down to 4 so the numbers stay simple. |
| Each teaspoon that reacts makes about 1.3 liters of carbon dioxide. | **Check** | 0.055 mol × 24.5 L/mol (room temperature) ≈ 1.35 L. Some CO₂ dissolves in the liquid, so a real glass makes a little less. The site says "roughly." |
| The fizzing is fast at first, then slows down. | OK | The simulation's timing is illustrative, not measured. |
| Leftover baking soda tastes bitter and a little soapy. | OK | A common cause of "soapy" baked goods is too much baking soda. |
| Extra acid makes food taste sour. | OK | |
| After the reaction, the liquid left in the glass is mostly water with a dissolved salt (sodium acetate). | Not on the site | The glass still shows liquid after "Vinegar left" reaches 0. A future "Tell me more" could explain this. |

## Recipe: Shake-it salad dressing
| Claim | Status | Notes |
|---|---|---|
| Vinegar is about 95% water. | OK | Table vinegar is about 4–7% acetic acid; the rest is almost all water. |
| Water pulls salt apart, so salt dissolves in vinegar but not in oil. | OK, simplified | Salt is ionic; water's polar molecules surround the ions. Salt is practically insoluble in oil. "Pulls apart" stands in for "dissociates." |
| Oil floats because it is less dense than vinegar. | OK | Olive oil ≈ 0.91 g/mL; vinegar ≈ 1.01 g/mL. |
| Shaking breaks oil into droplets; the mix turns cloudy because light bounces off them. | OK, simplified | Light scattering by droplets. |
| Tiny droplets of one liquid spread through another make an emulsion. Milk is one. | OK | Milk is fat droplets in water. |
| Oil and water don't push each other away; water sticks to itself much more than to oil. | OK, simplified | The hydrophobic effect. Avoids the common "oil and water repel" myth. |
| Mustard is an emulsifier; stuff from the seed coat wraps around oil droplets. | **Check** | Usually credited to mustard mucilage (seed-coat polysaccharides), with some help from seed proteins. Find a food-science source to cite. |
| Honey thickens the vinegar, so droplets rise more slowly. | OK | Higher viscosity of the water phase slows creaming. The site does not call honey an emulsifier. |
| Egg yolk is an emulsifier that holds mayonnaise together. | OK | Lecithin and yolk proteins. |
| A droplet half as wide rises about four times slower. | OK | Stokes' law: rising speed ∝ radius². |
| A plain shaken dressing separates within about a minute; with mustard it stays mixed much longer but still separates eventually. | **Check** | Matches common kitchen experience. Exact times depend on how hard you shake and how much mustard you use. |
| A mixed dressing coats leaves evenly; a separated one slides off and puddles. | OK, simplified | Common cooking advice. |
| Oil can't stick to leaves coated in water, so dry leaves hold dressing better. | OK | Standard advice for salad greens. |

## Shaker Lab
| Claim | Status | Notes |
|---|---|---|
| Plain jar comes apart in about 30 seconds; mustard + a good shake keeps it mostly mixed for 10 minutes. | Illustrative | The model in `src/data/shaker.js` is a cartoon tuned so the comparisons come out right (bigger droplets rise faster, merging without an emulsifier, honey and mustard thicken). The clock is sped up. Not a measured simulation. |
| A quick shake leaves big droplets that float up fast, even with mustard. | OK | Droplet size depends on how much energy goes into mixing. |

// Sizes shared by the pot, the water and the eggs. 1 unit is about 12 cm.
export const R_IN = 1; // inner radius of the pot
export const BOUNDS = R_IN * 2;
export const FLOOR_Y = 0.1; // pot floor, measured from the bottom of the pot
export const SURFACE_Y = 0.84; // water surface
export const POT_H = 0.95;
export const POT_Y = 0.34; // where the pot sits, on the burner grate

/** What the parts of the scene tell each other every frame, outside React. */
export function createGame() {
  return {
    look: 0, // 0 = red pot, 1 = glass pot with eggs cut open (eased)
    lookTarget: 0,
    above: 0, // 1 = camera looking down into the pot (eased)
    aboveTarget: 0,
    waterF: 212,
    boil: { current: 0 }, // how hard the water is boiling, 0 to 1
    eggs: [],
    focus: -1, // which egg the clock and the monitor follow
    pointer: { x: 0, y: 0, over: false }, // in page pixels, for the thermal probe
    audio: null,
    sim: null, // water surface, set by Boil
    splash: () => {}, // set by Boil: (x, z, strength)
    celebrate: () => {}, // set by Sparks: (position)
    toss: () => {}, // set by Eggs: put the next egg in
    lift: () => {}, // set by Eggs: take out the egg that has cooked longest
  };
}

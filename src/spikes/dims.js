import { Vector3 } from 'three';
import { freshBoil } from './boil.js';

// Sizes shared by the pot, the water and the eggs. 1 unit is about 12 cm.
export const R_IN = 1; // inner radius of the pot
export const BOUNDS = R_IN * 2;
export const FLOOR_Y = 0.1; // pot floor, measured from the bottom of the pot
export const SURFACE_Y = 0.84; // water surface
export const POT_H = 0.95;
export const STOVE_H = 0.46; // the stove under the burner
export const POT_Y = STOVE_H + 0.34; // where the pot sits, on the burner grate
export const WATER_Y = { value: SURFACE_Y }; // where the water surface is right now, while filling
export const BOWL = [2.6, 0, 0.1]; // ice water
export const PLATE = [2.5, 0, 3.2]; // where the cooked egg is opened

/** What the parts of the scene tell each other every frame, outside React. */
export function createGame() {
  return {
    look: 0, // 0 = red pot, 1 = glass pot with eggs cut open (eased)
    lookTarget: 0,
    above: 0, // 1 = camera looking down into the pot (eased)
    aboveTarget: 0,
    step: 'start', // id of the current guide step
    rate: 0, // how fast egg time runs (1 = 40 times real life)
    replay: false,
    iceGuess: null,
    gesture: null,
    heatPointer: null,
    autoHeat: false,
    moving: false, // the camera is between shots
    heat: 0,
    waterF: 70,
    fill: 0, // how full the pot is, 0 to 1
    pouring: 0, // water landing in the pot right now, 0 to 1
    jug: null, // set by Jug
    knobPos: new Vector3(), // set by Stove, for the arrow
    turning: false, // someone is holding the knob
    pot: freshBoil(), // the state of the boiling game, see boil.js
    spill: () => {}, // set by Boil: water jumps over the rim
    autoBoil: false, // "Boil it for me" is holding the knob
    boil: { current: 0 }, // how hard the water is boiling, 0 to 1
    eggs: [],
    focus: -1, // which egg the clock and the monitor follow
    pointer: { x: 0, y: 0, over: false }, // in page pixels, for the thermal probe
    audio: null,
    sim: null, // water surface, set by Boil
    splash: () => {}, // set by Boil: (x, z, strength)
    celebrate: () => {}, // set by Sparks: (position)
    spatter: () => {}, // set by Boil: (x, z) a bit of the stream landing
    pour: () => {}, // set by Jug: pour without dragging
    toss: () => {}, // set by Eggs: put the next egg in
    open: () => {}, // set by Eggs: open the cooled egg
    reset: () => {}, // set by Eggs: a fresh set of eggs
    lift: () => {}, // set by Eggs: take out the egg that has cooked longest
  };
}

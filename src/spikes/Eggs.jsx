import { Yolk } from './Yolks.jsx';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { BOWL, FLOOR_Y, PLATE, POT_H, POT_Y, SURFACE_Y } from './dims.js';
import { bendOf, timingZone } from './medals.js';
import { stir } from './cooking.js';
import { Utensils } from './Utensils.jsx';
import { iceRate, iceTarget, iceZone, settle, bathe } from './icebath.js';
import { BARE_SCALE, bareEgg } from './Peel.jsx';
import { makeEggGeometry, makeEggMaterial } from './eggs.js';
import { EGG_HEAT_GLSL, THERMAL, withThermal } from './thermal.js';
import { createEgg, heat, judge, ringCount, formatClock, YOLK_FRACTION, ICE_F, LAB_SPEED } from '../data/eggheat.js';

// Eggs you can pick up, drop in the water, cook and lift out again. Each one
// carries the real heat-conduction model from the Egg Heat Lab (data/eggheat.js),
// so what you see when it's cut open is what the math says.

const YOLK_EDGE = Math.round(YOLK_FRACTION * ringCount);
export const SCALE = 0.32; // half the egg's length
const LIE = 0.76 * SCALE; // center height when lying on its side
const WATER_TOP = POT_Y + SURFACE_Y;
const WATER_BED = POT_Y + FLOOR_Y + LIE - 0.008;
const CLEAR = POT_Y + POT_H + 0.42; // how high a held egg floats over the pot
const PLATED = ['peel', 'open'];
const IN_BOWL = [BOWL[0], 0.52, BOWL[2]];
const ON_PLATE = [PLATE[0], 0.3, PLATE[2]];
const IN_ICE = 0.42; // how far the egg can wander from the middle of the bowl
export const EGG_COUNT = 3;

const homes = (aspect) =>
  aspect >= 1.1
    ? [[-2.15, 1.15], [-1.88, 0.12], [-2.6, -0.65]]
    : [[-0.95, 2.25], [0, 2.75], [0.95, 2.25]];
const SPOTS = [[0, 0.2], [0, 0.2], [0, 0.2]]; // where eggs settle in the pot

// --- the cut face: colored by how hot or how cooked each ring of the egg is ---
function makeSectionMaterial() {
  const uniforms = {
    ringT: { value: new Float32Array(ringCount + 1).fill(40) },
    ringMax: { value: new Float32Array(ringCount + 1).fill(40) },
    hot: { value: 0 },
    heatView: { value: 0 },
  };
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.2, side: THREE.DoubleSide, transparent: true });
  m.userData.uniforms = uniforms;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vEgg;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvEgg = position.xy / ${SCALE.toFixed(3)};`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec2 vEgg;
         uniform float ringT[${ringCount + 1}];
         uniform float ringMax[${ringCount + 1}];
         uniform float hot;
         uniform float heatView;
         // 0 at the center, 1 at the shell, following the egg's own outline
         float eggRing(vec2 p) {
           float f = max(length(vec2(p.x / 0.76, p.y)), 1e-3);
           for (int i = 0; i < 3; i++) f = max(length(vec2(p.x / (0.76 * (1.0 - 0.14 * clamp(p.y / f, -1.0, 1.0))), p.y)), 1e-3);
           return clamp(f, 0.0, 1.0);
         }
         ${EGG_HEAT_GLSL}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float f = eggRing(vEgg);
         float at = f * ${ringCount.toFixed(1)};
         int i0 = int(floor(at));
         int i1 = min(i0 + 1, ${ringCount});
         float tempF = mix(ringT[i0], ringT[i1], fract(at));
         float peakF = mix(ringMax[i0], ringMax[i1], fract(at));
         float yolk = 1.0 - smoothstep(${(YOLK_FRACTION - 0.012).toFixed(3)}, ${(YOLK_FRACTION + 0.012).toFixed(3)}, f);
         float shell = smoothstep(0.955, 0.97, f);
         vec3 white = mix(vec3(0.5, 0.6, 0.6), vec3(0.93, 0.92, 0.87), smoothstep(140.0, 178.0, peakF));
         vec3 yolkColor = mix(vec3(1.0, 0.33, 0.01), vec3(0.93, 0.6, 0.15), smoothstep(145.0, 166.0, peakF));
         float green = step(150.0, hot) * (0.6 + 0.4 * clamp((hot - 150.0) / 200.0, 0.0, 1.0)) * smoothstep(0.11, 0.02, abs(f - ${YOLK_FRACTION.toFixed(2)}) - 0.01);
         yolkColor = mix(yolkColor, vec3(0.2, 0.25, 0.12), green);
         vec3 cooked = mix(mix(white, yolkColor, yolk), vec3(0.9, 0.82, 0.72), shell);
         diffuseColor.rgb = cooked * (1.0 - heatView);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         // runny yolk is glossy, set yolk is matte and crumbly
         roughnessFactor = mix(0.45, mix(0.08, 0.85, smoothstep(145.0, 166.0, peakF)), yolk);`
      )
      .replace(
        '#include <opaque_fragment>',
        `float yolkLine = 1.0 - smoothstep(0.004, 0.014, abs(f - ${YOLK_FRACTION.toFixed(2)}));
         vec3 thermal = mix(eggHeat(tempF), vec3(1.0), yolkLine * 0.55);
         thermal = mix(thermal, vec3(1.0, 0.95, 0.88), shell);
         outgoingLight = mix(outgoingLight, thermal, heatView);
         #include <opaque_fragment>`
      );
  };
  return m;
}

/** The egg as it is right now, for showing what it would be if cooking stopped here. */
const snapshot = (egg) => ({ kind: judge(egg), T: Float64Array.from(egg.T), max: Float64Array.from(egg.max), hot: egg.hot });

/** Fill in a timing bar: `from` is the left end, `span` how much it covers. */
function aim(tag, { band, near }, at, from, span) {
  const part = (f) => `${Math.max(0, Math.min(100, ((f - from) / span) * 100)).toFixed(2)}%`;
  const bar = tag.lastChild.style;
  bar.setProperty('--near-lo', part(near[0]));
  bar.setProperty('--lo', part(band[0]));
  bar.setProperty('--hi', part(band[1]));
  bar.setProperty('--near-hi', part(near[1]));
  bar.setProperty('--at', part(at));
}

function makeSectionGeometry() {
  const shape = new THREE.Shape();
  const at = (a) => [Math.sin(a) * (1 + 0.14 * Math.cos(a)) * 0.76 * SCALE, -Math.cos(a) * SCALE];
  for (let i = 0; i <= 96; i++) {
    const [x, y] = at((i / 96) * Math.PI * 2);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  return new THREE.ShapeGeometry(shape);
}

export function Eggs({ game, tags, onEgg, start = {} }) {
  const { camera, gl, size, pointer } = useThree();
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const groups = useRef([]);
  const wholes = useRef([]);
  const cracks = useRef([]);
  const hairline = useMemo(() => {
    const points = [0.1, 0.044, 0.053, -0.01, 0.008, -0.05, -0.09].map((x, i) => {
      const y = (i - 3) * 0.04;
      const radius = LIE * (1 - 0.14 * y / SCALE) * Math.sqrt(1 - (y / SCALE) ** 2);
      return new THREE.Vector3(x, y, Math.sqrt(radius ** 2 - x ** 2) + 0.002);
    });
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 36, 0.003, 5);
  }, []);
  const cuts = useRef([]);
  const others = useRef([]);
  const geo = useMemo(() => ({ whole: makeEggGeometry(SCALE), half: makeEggGeometry(SCALE, Math.PI / 2, Math.PI), face: makeSectionGeometry() }), []);
  // one shell material each, because each shell has its own temperature
  const shells = useMemo(
    () =>
      Array.from({ length: EGG_COUNT }, () => {
        const m = makeEggMaterial();
        m.side = THREE.DoubleSide;
        m.userData.shellF = { value: 40 };
        return withThermal(m, 'shellF', { uniforms: { shellF: m.userData.shellF } });
      }),
    []
  );
  const faces = useMemo(() => Array.from({ length: EGG_COUNT }, makeSectionMaterial), []);
  const whatIf = useMemo(makeSectionMaterial, []); // the cut face of the egg that stopped cooking
  const v = useMemo(() => ({ ray: new THREE.Raycaster(), p: new THREE.Vector3(), q: new THREE.Quaternion(), m: new THREE.Matrix4(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), e: new THREE.Euler() }), []);
  const callback = useRef(onEgg);
  const counted = useRef(start.eggs || 0);
  callback.current = onEgg;

  useMemo(() => {
    const slots = homes(size.width / size.height);
    game.eggs = slots.map(([x, z], i) => {
      const egg = createEgg('large');
      const inPot = i < (start.eggs || 0);
      if (inPot && start.cook) heat(egg, start.cook, 212);
      const chilling = inPot && ['ice', ...PLATED].includes(game.step);
      const plated = chilling && PLATED.includes(game.step);
      const liftF = egg.T[0];
      const before = inPot ? snapshot(egg) : null;
      if (plated) bathe(egg);
      return {
        i, liftF, before, flip: 0, wait: 0, depth: 0, rough: false, offset: 0, cut: 0, pressure: 0, split: 0, peeled: game.step === 'open',
        state: plated ? 'plated' : chilling ? 'cooling' : inPot ? 'water' : 'home',
        pos: chilling ? new THREE.Vector3(...(plated ? ON_PLATE : IN_BOWL)) : inPot ? new THREE.Vector3(SPOTS[i][0], WATER_BED, SPOTS[i][1]) : new THREE.Vector3(x, LIE, z),
        vel: new THREE.Vector3(),
        egg,
        time: inPot ? start.cook || 0 : 0,
        result: null,
        path: null,
        log: [], // [seconds, white next to the yolk, middle of the yolk], for the monitor
        u: 0,
        pop: 1,
        turn: 0.5 - i * 0.6,
      };
    });
  }, [game]); // eslint-disable-line react-hooks/exhaustive-deps

  const home = (e) => {
    const [x, z] = homes(size.width / size.height)[e.i];
    // on a phone there's no room for them until it's their turn
    const wait = size.width / size.height < 1.1 && ['pour', 'boil'].includes(game.step) ? 7 : 0;
    return [x - wait, z - 0.42 * game.above]; // from above, keep the row clear of the buttons
  };
  const fresh = (e) => Object.assign(e, { egg: createEgg('large'), before: null, flip: 0, wait: 0, white: 40, inBand: false, depth: 0, rough: false, offset: 0, bend: 0, lean: 0, sliceHelped: false, cut: 0, pressure: 0, split: 0, peeled: false, autoSplit: false, cracked: false, time: 0, result: null, pop: 1, log: [], ice: null, wander: null });

  // Fly along a smooth curve from where the egg is to `to`, clearing the pot's rim.
  const fly = (e, state, to) => {
    const a = e.pos.clone();
    const b = new THREE.Vector3(...to);
    const top = state === 'toPlate' ? 0.6 : Math.max(a.y, b.y, CLEAR + 0.3);
    e.path = new THREE.CubicBezierCurve3(a, new THREE.Vector3(a.x, top + 0.7, a.z), new THREE.Vector3(b.x, top + 0.5, b.z), b);
    e.u = 0;
    e.state = state;
  };
  const goHome = (e) => {
    e.rough = false;
    const [x, z] = home(e);
    fly(e, 'returning', [x, LIE, z]);
  };

  // A drawn line becomes the cut, if it goes far enough down the egg.
  const finishLine = ({ egg: e, points, mid, width, height }) => {
    const ys = points.map((p) => p[1]);
    const down = Math.max(...ys) - Math.min(...ys);
    if (points.length < 3 || down < height * 0.7) {
      game.shortLine = performance.now(); // too short: try again
      game.drawLine?.(null);
      return;
    }
    e.bend = bendOf(points) / width;
    // the halves split where the line crossed the egg's middle
    const across = points.reduce((best, p) => (Math.abs(p[1] - mid[1]) < Math.abs(best[1] - mid[1]) ? p : best));
    e.offset = THREE.MathUtils.clamp(((across[0] - mid[0]) / width) * 2 * LIE, -0.102, 0.102);
    // A crooked line cuts a lopsided egg: it bows toward one side, so that half
    // comes out bigger and the cut faces slant. `lean` is which way and how much.
    const [ax, ay] = points[0];
    const [bx, by] = points[points.length - 1];
    const most = points.reduce((best, p) => (Math.abs(p[0] - (ax + (bx - ax) * ((p[1] - ay) / (by - ay || 1)))) > Math.abs(best[0] - (ax + (bx - ax) * ((best[1] - ay) / (by - ay || 1)))) ? p : best));
    const side = Math.sign(most[0] - (ax + (bx - ax) * ((most[1] - ay) / (by - ay || 1)))) || 1;
    const tilt = (bx - ax) / (by - ay || 1); // a slanted line slants the faces too
    e.lean = THREE.MathUtils.clamp(side * Math.max(0, e.bend - 0.02) * 2.4 + tilt * 0.35, -0.45, 0.45);
    e.autoSplit = true;
    game.audio?.press();
  };

  // Bobbing in the ice water, drifting to wherever it was slid.
  const floatInIce = (e, t, dt, up = 0) => {
    const [x, z] = e.wander ?? [0, 0];
    const k = Math.min(1, dt * 10);
    e.pos.x += (IN_BOWL[0] + x - e.pos.x) * k;
    e.pos.z += (IN_BOWL[2] + z - e.pos.z) * k;
    e.pos.y += (IN_BOWL[1] + up + Math.sin(t * 2.2 + e.i) * 0.025 - e.pos.y) * k;
  };

  const idle = () => game.eggs.every((o) => o.state === 'home' || o.state === 'open');

  useEffect(() => {
    game.toss = () => {
      if (!idle()) return;
      const e = game.eggs[0];
      fly(e, 'tossed', [SPOTS[e.i][0] * 0.6, CLEAR + 0.15, SPOTS[e.i][1] * 0.6]);
    };
    game.lift = () => {
      const e = game.eggs[game.focus];
      if (e?.state !== 'water') return;
      game.gesture = null;
      gl.domElement.style.cursor = '';
      e.liftF = e.egg.T[0];
      e.before = snapshot(e.egg);
      game.splash(e.pos.x, e.pos.z, 0.55);
      fly(e, 'toBowl', IN_BOWL);
    };
    game.stir = () => {
      const e = game.eggs[game.focus];
      if (e?.ice && e.state === 'cooling') e.ice.auto = true;
    };
    // out of the ice bath, scored on when it happened
    game.iceOut = () => {
      const e = game.eggs[game.focus];
      if (e?.state !== 'cooling' || !e.ice || e.ice.progress < 1) return;
      e.ice.out = e.ice.t;
      e.ice.zone = iceZone(e.ice, e.ice.t);
      settle(e.egg);
      e.state = 'ready';
      game.gesture = null;
      gl.domElement.style.cursor = '';
      game.audio?.splash(0.3);
    };
    game.open = () => {
      const e = game.eggs[game.focus];
      if (!e || e.state === 'open') return;
      game.gesture = null;
      gl.domElement.style.cursor = '';
      if (!e.cut) e.offset = 0;
      e.sliceHelped = true;
      e.autoSplit = true;
      game.drawLine?.(null);
    };
    game.reset = () => {
      game.peel?.reset();
      game.focus = -1;
      for (const e of game.eggs) {
        fresh(e);
        e.path = null;
        e.state = 'home';
        const [x, z] = home(e);
        e.pos.set(x, LIE, z);
      }
    };
    const move = (ev) => {
      const pull = game.gesture;
      if (!pull || pull.id !== ev.pointerId) return;
      if (pull.ice) {
        if (pull.egg.ice.auto) return;
        // slide it around on the water: find where the pointer meets the water's surface
        v.ray.setFromCamera({ x: ev.clientX / size.width * 2 - 1, y: 1 - ev.clientY / size.height * 2 }, camera);
        const { origin, direction } = v.ray.ray;
        if (direction.y > -0.05) return;
        v.p.copy(origin).addScaledVector(direction, (IN_BOWL[1] - origin.y) / direction.y);
        const dx = v.p.x - IN_BOWL[0];
        const dz = v.p.z - IN_BOWL[2];
        const r = Math.hypot(dx, dz);
        const k = r > IN_ICE ? IN_ICE / r : 1;
        stir(pull.egg.ice, dx, dz);
        pull.egg.wander = [dx * k, dz * k];
        return;
      }
      if (pull.draw) {
        const p = [ev.clientX - pull.rect.left, ev.clientY - pull.rect.top];
        const last = pull.points[pull.points.length - 1];
        if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 2) pull.points.push(p);
        game.drawLine?.(pull.points);
      }
    };
    const release = (ev) => {
      if (ev.type === 'pointerup') move(ev);
      if (game.gesture && (game.gesture.id === ev.pointerId || ev.type === 'blur')) {
        if (game.gesture.draw) finishLine(game.gesture);
        game.gesture = null;
        gl.domElement.style.cursor = '';
      }
      if (game.heatPointer === ev.pointerId || ev.type === 'blur') game.heatPointer = null;
      const e = game.eggs.find((o) => o.state === 'held');
      if (!e) return;
      gl.domElement.style.cursor = '';
      // Go by where the player let go: after a quick flick the egg is still catching up.
      holdPoint(pointer);
      e.rough = e.depth < 0.75;
      if (!v.overPot || ev.type !== 'pointerup') goHome(e);
      else if (!e.rough) {
        e.state = 'lowering';
        e.u = 0;
      } else if (Math.hypot(e.pos.x, e.pos.z) < 0.85 && e.pos.y > WATER_TOP) {
        e.state = 'falling';
        e.vel.set(e.vel.x * 0.15, Math.min(0, e.vel.y * 0.2), 0);
      } else fly(e, 'tossed', [SPOTS[e.i][0] * 0.6, CLEAR + 0.15, SPOTS[e.i][1] * 0.6]);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('blur', release);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('blur', release);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  });

  const grab = (i) => (ev) => {
    const e = game.eggs[i];
    if (game.step === 'watch' && !game.moving && e.state === 'water' && !game.autoHeat && game.heatPointer === null) {
      ev.stopPropagation();
      gl.domElement.setPointerCapture(ev.pointerId);
      game.heatPointer = ev.pointerId;
      game.audio?.press();
      return;
    }
    if (game.step === 'open' && e.state === 'plated' && !game.moving && !game.gesture && !e.autoSplit) {
      ev.stopPropagation();
      game.audio?.press();
      gl.domElement.setPointerCapture(ev.pointerId);
      gl.domElement.style.cursor = 'grabbing';
      // draw the cut: a line down the egg, judged on how straight it is
      const rect = gl.domElement.getBoundingClientRect();
      const at = (p) => [(p.x * 0.5 + 0.5) * size.width, (0.5 - p.y * 0.5) * size.height];
      const mid = at(v.p.copy(e.pos).project(camera));
      const side = at(v.x.copy(e.pos).setX(e.pos.x + LIE).project(camera));
      const end = at(v.x.copy(e.pos).setZ(e.pos.z + SCALE).project(camera));
      game.gesture = {
        id: ev.pointerId, draw: true, egg: e, rect, mid,
        width: Math.max(20, Math.abs(side[0] - mid[0]) * 2), // the egg's width on screen
        height: Math.max(30, Math.abs(end[1] - mid[1]) * 2),
        points: [[ev.clientX - rect.left, ev.clientY - rect.top]],
      };
      game.drawLine?.(game.gesture.points);
      return;
    }
    // stirred: now a tap takes it out, timed to the moment the finger goes down
    if (game.step === 'ice' && e.state === 'cooling' && e.ice?.progress >= 1 && !game.moving) {
      ev.stopPropagation();
      game.iceOut();
      return;
    }
    if (game.step === 'ice' && e.state === 'cooling' && e.ice && !e.ice.auto && !game.moving && !game.gesture) {
      ev.stopPropagation();
      game.audio?.press();
      gl.domElement.setPointerCapture?.(ev.pointerId);
      gl.domElement.style.cursor = 'grabbing';
      e.ice.last = null;
      game.gesture = { id: ev.pointerId, ice: true, egg: e };
      return;
    }
    const allowed = (game.step === 'egg' && e.state === 'home' && idle()) || (game.step === 'lift' && e.state === 'water');
    if (!allowed || game.moving || game.gesture) return;
    ev.stopPropagation();
    game.audio?.press();
    if (e.state === 'water') {
      game.lift(); // out on the press itself, so the timing is exactly when you tap
      return;
    }
    gl.domElement.setPointerCapture?.(ev.pointerId);
    gl.domElement.style.cursor = 'grabbing';
    e.depth = 0;
    e.state = 'held';
    e.vel.set(0, 0, 0);
  };

  // Where a held egg should be: under the pointer, but lifted clear of the pot.
  const holdPoint = (pointer) => {
    v.ray.setFromCamera(pointer, camera);
    const { origin, direction } = v.ray.ray;
    if (direction.y < -0.75) {
      // Looking down: slide it across the page, rising as it nears the pot.
      v.p.copy(origin).addScaledVector(direction, (1.3 - origin.y) / direction.y);
      const r = Math.hypot(v.p.x, v.p.z);
      v.overPot = r < 1.12;
      v.p.y = THREE.MathUtils.lerp(CLEAR, 0.7, THREE.MathUtils.smoothstep(r, 1.3, 2.0));
      return v.p;
    }
    const onPlane = (z) => v.p.copy(origin).addScaledVector(direction, (z - origin.z) / direction.z);
    onPlane(0.3);
    if (v.p.y < 0.9) onPlane(Math.abs(v.p.x) < 1.5 ? 2.0 : 0.9); // in front of the pot
    const overPot = Math.abs(v.p.x) < 1.5 && v.p.z < 1;
    v.p.y = Math.min(3.6, Math.max(v.p.y, overPot ? CLEAR : 0.4));
    v.overPot = Math.abs(v.p.x) < 1.15 && overPot;
    return v.p;
  };

  useFrame(({ clock, pointer }, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30);
    const t = clock.elapsedTime;
    const inside = game.look > 0.5;
    const boil = game.boil.current;

    const count = game.eggs.filter((o) => o.state === 'water').length;
    if (count !== counted.current) {
      counted.current = count;
      callback.current({ kind: 'count', count });
    }

    for (const e of game.eggs) {
      const { pos, vel } = e;
      if (e.state === 'held') {
        // a soft spring, so it trails the pointer a little and swings
        const target = holdPoint(pointer);
        const centered = v.overPot && Math.hypot(target.x, target.z) < 0.84 && Math.abs(pos.x) < 0.9;
        e.depth = THREE.MathUtils.clamp(e.depth + dt * (centered ? 1.65 : -5), 0, 1);
        if (centered) target.y = THREE.MathUtils.lerp(target.y, WATER_TOP + LIE * 0.58, e.depth);
        vel.addScaledVector(v.x.copy(target).sub(pos), 190 * dt).multiplyScalar(Math.exp(-20 * dt));
        pos.addScaledVector(vel, dt);
      } else if (e.state === 'lowering') {
        e.u = Math.min(1, e.u + (still ? 1 : dt * 4.2));
        pos.x *= 1 - e.u * dt * 3;
        pos.y += (WATER_TOP + 0.125 - pos.y) * e.u;
        if (e.u === 1) {
          e.state = 'falling';
          vel.set(-0.29, -0.17, 0);
        }
      } else if (e.state === 'falling') {
        vel.y -= 11 * dt;
        pos.addScaledVector(vel, dt);
        pos.x += (SPOTS[e.i][0] * 0.8 - pos.x) * dt * 3;
        pos.z += (SPOTS[e.i][1] * 0.8 - pos.z) * dt * 3;
        if (pos.y < WATER_TOP + LIE * 0.5) {
          e.state = 'water';
          game.splash(pos.x, pos.z, e.rough ? 1 : 0.23);
          if (e.rough) game.audio?.rattle();
          game.focus = e.i;
          callback.current({ kind: 'in' });
        }
      } else if (e.state === 'water') {
        // sinks with drag, then gets jostled along the bottom by the boil
        vel.y += (-5.5 - vel.y * 5) * dt;
        vel.x += ((SPOTS[e.i][0] - pos.x) * 4 - vel.x * 3 + Math.sin(t * 3.1 + e.i * 2) * boil * 0.6) * dt;
        vel.z += ((SPOTS[e.i][1] - pos.z) * 4 - vel.z * 3) * dt;
        pos.addScaledVector(vel, dt);
        const bed = WATER_BED + Math.abs(Math.sin(t * 6.3 + e.i * 1.7)) * 0.035 * boil * boil;
        if (pos.y < bed) {
          if (vel.y < -0.5) game.audio?.clink();
          pos.y = bed;
          vel.y = 0;
        }
        const passed = dt * LAB_SPEED * game.rate;
        if (passed > 0) heat(e.egg, passed, game.waterF);
        if (Math.floor(e.time / 60) !== Math.floor((e.time + passed) / 60)) game.audio?.tick();
        e.time += passed;
        e.white = e.egg.T[YOLK_EDGE + 1];
        const last = e.log.at(-1);
        if (passed > 0 && (!last || e.time - last[0] > 4 || (e.white >= 160 && last[1] < 160))) {
          e.log.push([e.time, e.white, e.egg.T[0]]);
        }
      } else if (e.path) {
        e.u = Math.min(1, e.u + (still ? 1 : dt / (e.state === 'tossed' ? 0.75 : e.state === 'toBowl' ? 1.45 : 1.05)));
        const k = e.u * e.u * (3 - 2 * e.u);
        e.path.getPoint(k, pos);
        if (e.u === 1) {
          e.path = null;
          if (e.state === 'tossed') {
            e.state = e.rough ? 'falling' : 'lowering';
            e.u = 0;
            vel.set(0, -1, 0);
          } else if (e.state === 'toBowl') {
            e.state = 'cooling';
            e.u = 0;
            e.ice = { t: 0, progress: 0, turn: 0, ...iceTarget(e.egg) };
            game.audio?.splash(0.4);
          } else if (e.state === 'toPlate') {
            e.state = 'plated';
          } else e.state = 'home';
        }
      } else if (e.state === 'cooling') {
        e.ice ??= { t: 0, progress: 0, turn: 0, ...iceTarget(e.egg) };
        if (game.step === 'ice' && !game.moving) {
          const ice = e.ice;
          if (ice.auto) {
            ice.turn += Math.sign(ice.turn || 1) * dt * 4.8;
            ice.progress = Math.min(1, Math.abs(ice.turn) / (3 * Math.PI));
            e.wander = [0.37 * Math.cos(ice.turn), 0.37 * Math.sin(ice.turn)];
          }
          if (ice.progress < 1) {
            // stirring carries the bath up to shortly before the peak
            const next = ice.stirred * ice.progress;
            if (next > ice.t) {
              heat(e.egg, next - ice.t, ICE_F);
              ice.t = next;
            }
          } else {
            if (game.gesture?.ice) game.gesture = null; // the stir is over; the next touch takes it out
            ice.auto = false;
            const passed = dt * iceRate(ice.t, ice);
            ice.t += passed;
            heat(e.egg, passed, ICE_F);
            if (ice.t >= ice.end) game.iceOut(); // left too long: it comes out by itself
          }
        }
        floatInIce(e, t, dt);
      } else if (e.state === 'ready' && game.step === 'ice') {
        floatInIce(e, t, dt, 0.12); // lifted a little, out of the water
      } else if (e.state === 'ready' && game.step === 'peel') {
        fly(e, 'toPlate', ON_PLATE);
      } else if (e.state === 'plated') {
        if (e.autoSplit) e.pressure = Math.min(1, e.pressure + (still ? 1 : dt * 1.45));
        // Let the edge catch up with the hand, slowing as it meets the yolk.
        if (e.cut === 0 && e.pressure > 0) game.audio?.slice();
        const speed = 3.6 - 2 * Math.sin(e.cut * Math.PI);
        const before = e.cut;
        e.cut = Math.min(e.pressure, e.cut + (still ? 1 : dt * speed));
        if (before < 1 && e.cut === 1) game.audio?.clink();
        if (e.cut === 1) e.split = Math.min(1, e.split + (still ? 1 : dt * 2.05));
        if (e.split === 1) {
          game.gesture = null;
          gl.domElement.style.cursor = '';
          e.result = judge(e.egg);
          e.state = 'open';
          game.drawLine?.(null);
          e.pop = still ? 1 : 0;
          callback.current({ kind: 'result', result: e.result, stopped: e.before?.kind ?? e.result, time: e.time, liftF: e.liftF, ice: e.ice?.zone, offset: e.offset, bend: e.bend, sliceHelped: e.sliceHelped, peak: e.egg.max[0], pos: e.pos.clone() });
        }
      } else if (e.state === 'ready' || e.state === 'open') {
        // Resting where it landed. After a good look at the real egg, one half
        // turns over like a card to show the egg that stopped cooking.
        if (e.state === 'open' && game.compare && game.step === 'result' && !game.moving) {
          e.wait += dt;
          if (e.wait > 1.5 || still) {
            if (e.flip === 0) game.audio?.camera();
            e.flip = Math.min(1, e.flip + (still ? 1 : dt / 0.7));
          }
        }
      } else {
        const [x, z] = home(e); // also follows a window resize
        pos.x += (x - pos.x) * Math.min(1, dt * 8);
        pos.z += (z - pos.z) * Math.min(1, dt * 8);
        pos.y = LIE;
      }

      // tell the water, so it makes way
      const wet = pos.y < WATER_TOP + 0.45 && Math.abs(pos.x) < 1 && ['water', 'falling', 'held', 'toBowl'].includes(e.state);
      game.sim?.moveObject(e.i, pos.x, pos.y - WATER_TOP, pos.z, wet ? 0.27 : 0);

      // --- draw ---
      const g = groups.current[e.i];
      if (!g) continue;
      const open = e.state === 'open';
      const onPlate = open || e.state === 'plated';
      const sliced = onPlate || (inside && e.state === 'water');
      wholes.current[e.i].visible = !sliced;
      cracks.current[e.i].visible = !sliced && e.rough && ['water', 'toBowl', 'cooling', 'ready'].includes(e.state);
      // while it's being peeled, Peel.jsx draws it; after that the halves are bare egg white
      const peeling = e.state === 'plated' && !e.peeled && game.step === 'peel';
      cuts.current[e.i].visible = sliced && !peeling;
      others.current[e.i].visible = onPlate && !peeling;
      for (const half of [cuts.current[e.i], others.current[e.i]]) {
        half.children[0].material = e.peeled ? bareEgg : shells[e.i];
        half.scale.setScalar(e.peeled ? BARE_SCALE : 1);
      }
      g.position.copy(pos);
      const slump = open && e.result === 'runny-white';
      if (slump) g.position.y -= 0.052;
      e.pop = Math.min(1, e.pop + dt * 2.2);
      const spring = 1 + Math.sin(e.pop * 9) * Math.exp(-e.pop * 5) * 0.35 * (open ? 1 : 0);
      g.scale.setScalar(spring);
      if (slump) g.scale.set(1.055, 0.91, 0.82);
      // The two cut faces meet at the seam, then roll outward under the finger.
      const angle = onPlate ? (1 - e.split) * Math.PI / 2 : 0;
      cuts.current[e.i].rotation.y = angle;
      others.current[e.i].rotation.y = -angle;
      if (onPlate) {
        const spread = 0.265 * Math.cos(angle);
        const shift = e.offset * (1 - e.split);
        // off-center or crooked: one half bigger than the other, with slanted faces
        const uneven = THREE.MathUtils.clamp(e.offset + (e.lean ?? 0) * LIE * 0.5, -0.13, 0.13);
        const ratio = uneven / LIE;
        g.scale.z *= 1 - 0.095 * Math.sin(Math.PI * e.cut);
        for (const [half, sign] of [[cuts.current[e.i], 1], [others.current[e.i], -1]]) {
          const flipped = sign < 0 && e.flip > 0.5; // the what-if half is a clean, even one
          const r = flipped ? 0 : ratio;
          half.scale.z *= 1 + sign * r;
          half.scale.x *= 1 - 0.42 * r ** 2 + sign * r * 0.56 * e.split;
          if (sign < 0) half.scale.x *= Math.max(0.03, Math.abs(Math.cos(Math.PI * e.flip)));
          half.position.x = shift - sign * spread;
          half.position.y = flipped ? 0 : -sign * uneven * Math.sin(e.split * Math.PI);
          half.rotation.z = flipped ? 0 : (e.lean ?? 0) * 0.5 * e.split;
          half.position.z = 0;
        }
        v.q.setFromEuler(v.e.set(-1.55 + (0.7 - 0.4 * game.above) * e.split, 0, 0));
      } else if (sliced) {
        // long axis across the view, cut face toward the camera
        v.z.copy(camera.position).sub(pos).multiply(v.p.set(1, 0.7 + 0.3 * game.above, 1)).normalize();
        v.y.set(0, 1, 0).cross(v.z).normalize();
        v.x.crossVectors(v.y, v.z);
        v.q.setFromRotationMatrix(v.m.makeBasis(v.x, v.y, v.z));
        cuts.current[e.i].position.set(0, 0, 0);
      } else {
        const j = e.state === 'water' ? boil * boil : 0;
        const swing = e.state === 'lowering' ? e.u * 0.35 : e.state === 'held' ? THREE.MathUtils.clamp(-vel.x * 0.09, -0.6, 0.6) : 0;
        const spin = e.path && e.state === 'returning' ? e.u * Math.PI * 2 : 0;
        v.q.setFromEuler(v.e.set(Math.cos(t * 4.3 + e.i * 2) * 0.05 * j, e.turn, Math.PI / 2 + swing + spin + Math.sin(t * 5 + e.i) * 0.07 * j, 'YXZ'));
      }
      g.quaternion.slerp(v.q, onPlate || e.path ? 1 : Math.min(1, dt * 14));

      const u = faces[e.i].userData.uniforms;
      u.ringT.value.set(e.egg.T);
      u.ringMax.value.set(e.egg.max);
      u.hot.value = e.egg.hot;
      u.heatView.value = onPlate ? THERMAL.value : 1;
      const showing = e.flip > 0.5 && e.before;
      others.current[e.i].children[1].material = showing ? whatIf : faces[e.i];
      if (showing) {
        const w = whatIf.userData.uniforms;
        w.ringT.value.set(e.before.T);
        w.ringMax.value.set(e.before.max);
        w.hot.value = e.before.hot;
        w.heatView.value = THERMAL.value;
      }
      shells[e.i].userData.shellF.value = e.egg.T[ringCount];

      game.iceEgg = e.state === 'cooling' || (e.state === 'ready' && game.step === 'ice') ? pos : game.iceEgg;

      // --- the label that follows it ---
      const tag = tags.current[e.i];
      if (tag) {
        const show = !game.moving && ((e.state === 'water' && (inside || game.step === 'lift' || game.step === 'watch')) || e.state === 'cooling' || e.state === 'ready');
        // the moment you pull, the bar freezes so you can see where you stopped
        const pulled = !game.moving && ((game.step === 'lift' && e.state === 'toBowl') || (game.step === 'ice' && e.state === 'ready'));
        const icing = game.step === 'ice' && Boolean(e.ice) && (e.state === 'cooling' || e.state === 'ready');
        tag.classList.toggle('is-shown', show || pulled);
        tag.classList.toggle('is-pulled', pulled);
        const timingIce = icing && e.ice.progress >= 1;
        tag.classList.toggle('is-aiming', (game.step === 'lift' && (e.state === 'water' || pulled)) || timingIce);
        tag.classList.toggle('is-free', game.step === 'lift' && Boolean(game.target.needs));
        if (show) {
          v.p.copy(pos);
          v.p.y = game.step === 'lift' && e.state === 'water' ? pos.y + 0.36 : e.state === 'water' ? (inside ? pos.y + 0.3 : WATER_TOP + 0.1) : pos.y + 0.42;
          if (icing && !timingIce) v.p.set(IN_BOWL[0], 1.02, IN_BOWL[2]);
          v.p.project(camera);
          tag.style.transform = `translate(-50%, -100%) translate(${((v.p.x * 0.5 + 0.5) * size.width).toFixed(1)}px, ${((0.5 - v.p.y * 0.5) * size.height - game.above * size.height * 0.055).toFixed(1)}px)`;
          const chilling = e.state === 'cooling' || e.state === 'ready';
          tag.firstChild.textContent = chilling
            ? `Middle: ${Math.round(e.liftF)}°F → ${Math.round(e.egg.T[0])}°F`
            : `${Math.round(e.egg.T[0])}°F in the middle`;
          if (game.step === 'watch') tag.children[1].textContent = `White ${Math.floor(e.white)}°F · ${e.white >= 160 ? 'Firm' : e.white >= 140 ? 'Setting' : 'Raw'}`;
          else if (timingIce) {
            const at = e.ice.out ?? e.ice.t;
            const zone = iceZone(e.ice, at);
            if (zone === 'gold' && !e.inBand && e.state === 'cooling') game.audio?.clink();
            e.inBand = zone === 'gold';
            tag.firstChild.textContent = `Middle: ${Math.round(e.liftF)}°F → ${Math.round(e.egg.T[0])}°F`;
            tag.children[1].textContent = zone === 'gold' ? 'Gold!' : zone === 'silver' ? 'Close' : at < e.ice.near[0] ? 'Still warming' : 'Late';
            tag.dataset.zone = zone;
            aim(tag, e.ice, at, e.ice.stirred, e.ice.peakAt + 30 - e.ice.stirred);
          } else if (icing) {
            tag.firstChild.textContent = 'Stir in circles';
            tag.children[1].textContent = Math.floor(e.ice.progress * 100) + '%';
            tag.removeAttribute('data-zone');
          } else if (chilling) tag.children[1].textContent = `Shell ${Math.round(e.egg.T[ringCount])}°F`;
          else if (game.step === 'lift' && game.target.needs) {
            // no gold zone: just how hot the middle is, and how hot this yolk has to get
            const { needs, becomes } = game.target;
            tag.children[1].textContent = `${becomes} at ${needs}°F`;
            tag.removeAttribute('data-zone');
            aim(tag, { band: [needs, needs], near: [needs, needs] }, e.egg.T[0], needs - 50, 70);
          } else if (game.step === 'lift') {
            const { band, near } = game.target;
            const [low] = band;
            const mid = Math.round(e.egg.T[0]);
            const zone = timingZone(game.target, e.egg.T[0]);
            if (zone === 'gold' && !e.inBand) game.audio?.clink();
            e.inBand = zone === 'gold';
            tag.children[1].textContent = zone === 'gold' ? 'Gold!' : zone === 'silver' ? 'Close' : e.egg.T[0] < near[0] ? 'Early' : 'Late';
            tag.dataset.zone = zone;
            // the bar: 20 degrees before the gold window to 10 after
            aim(tag, game.target, e.egg.T[0], (band[0] + band[1]) / 2 - 20, 30);
            // ticks faster and faster as the target gets close
            if (mid !== e.ticked && mid < low && mid >= low - 12 && (low - mid) % 3 === 0) game.audio?.tick();
            e.ticked = mid;
          }
        }
      }
    }
  });

  return <>
    <Yolk game={game} side={-1} still={still} />
    <Yolk game={game} side={1} still={still} />
    <Utensils game={game} still={still} grab={grab} />
    {Array.from({ length: EGG_COUNT }, (_, i) => (
    <group key={i} ref={(o) => ((groups.current[i] = o), game.eggs[i] && (game.eggs[i].group = o))}>
      <mesh ref={(o) => (cracks.current[i] = o)} geometry={hairline} visible={false}>
        <meshBasicMaterial color="#9e7150" />
      </mesh>
      <mesh ref={(o) => (wholes.current[i] = o)} geometry={geo.whole} material={shells[i]} castShadow receiveShadow />
      <group ref={(o) => (cuts.current[i] = o)} visible={false}>
        <mesh geometry={geo.half} material={shells[i]} castShadow />
        <mesh geometry={geo.face} material={faces[i]} renderOrder={5.5} />
      </group>
      <group ref={(o) => (others.current[i] = o)} visible={false}>
        <mesh geometry={geo.half} material={shells[i]} castShadow />
        <mesh geometry={geo.face} material={faces[i]} />
      </group>
      {/* a bigger invisible target, so small fingers can grab it */}
      <mesh
        visible={false}
        onPointerDown={grab(i)}
        onPointerOver={() => gl.domElement.style.cursor !== 'grabbing' && (gl.domElement.style.cursor = game.step === 'lift' ? 'pointer' : 'grab')}
        onPointerOut={() => gl.domElement.style.cursor !== 'grabbing' && (gl.domElement.style.cursor = '')}
      >
        <sphereGeometry args={[0.46, 12, 8]} />
      </mesh>
    </group>
  ))}</>;
}

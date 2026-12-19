import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { PLATE } from './dims.js';
import { makeEggGeometry } from './eggs.js';
import { THERMAL_GLSL, thermalUniforms } from './thermal.js';

// Cracking and peeling. The shell is divided into jagged cells (a Voronoi
// pattern: every point belongs to its nearest seed). A tap cracks the cells
// around your finger. A swipe pulls cracked cells off, and each one flies away
// as its own piece of shell and lands on the plate.

const N = 30;
const SCALE = 0.32; // same size as the eggs in Eggs.jsx
const BARE = 0.965; // the egg under the shell is a little smaller
const TAP = 0.88; // how far cracks run from a tap, as an angle in radians
const FLIGHT = 0.5;
const LIFT = 0.13; // a piece hinges up off the egg before it lets go
const THICK = 0.015; // real shell is thinner, but then you couldn't see its edge
const LAYERS = 5; // drawn one inside the other, so a broken edge looks solid
const DENTS = 14;
const CRUMBS = 110;
const TIP = 0.72; // seeds further out than this sit at the ends of the egg

const seeds = Array.from({ length: N }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / N;
  const a = i * 2.39996 + Math.sin(i * 12.9) * 0.28;
  const r = Math.sqrt(1 - y * y);
  return new THREE.Vector3(Math.cos(a) * r, y + Math.sin(i * 7.7) * 0.05, Math.sin(a) * r).normalize();
});

// The same wobble in JavaScript and in the shader, so a tap hits the piece you see.
// A zigzag instead of a wave gives sharp corners, the way shell really breaks.
const s = Math.sin;
const zig = (x) => Math.asin(Math.sin(x)) / (Math.PI / 2);
function warp(d) {
  return new THREE.Vector3(
    d.x + 0.07 * s(d.y * 6 + 1) + 0.062 * zig(d.z * 17 + d.y * 7) + 0.024 * zig(d.y * 41),
    d.y + 0.07 * s(d.z * 6 + 2.3) + 0.062 * zig(d.x * 17 + d.z * 7) + 0.024 * zig(d.z * 41),
    d.z + 0.07 * s(d.x * 6 + 4) + 0.062 * zig(d.y * 17 + d.x * 7) + 0.024 * zig(d.x * 41)
  );
}
const directionOf = (p) => new THREE.Vector3(p.x / 0.76, p.y, p.z / 0.76).normalize();
function nearest(d) {
  const w = warp(d);
  let a = 0;
  let b = 0;
  let da = 9;
  let db = 9;
  seeds.forEach((seed, i) => {
    const k = w.distanceTo(seed);
    if (k < da) [db, b, da, a] = [da, a, k, i];
    else if (k < db) [db, b] = [k, i];
  });
  return { a, b, gap: db - da };
}

const CELLS = /* glsl */ `
  uniform vec3 seeds[${N}];
  uniform float cracked[${N}];
  uniform float gone[${N}];
  uniform vec4 dents[${DENTS}]; // where you tapped, and how far the mark has spread
  uniform float shine;
  varying vec3 vEggAt;
  vec3 zig(vec3 x) { return asin(clamp(sin(x), -1.0, 1.0)) / 1.5708; }
  // x: cell, y: next nearest cell, z: distance to the crack between them
  vec3 shellCell() {
    vec3 d = normalize(vec3(vEggAt.x / 0.76, vEggAt.y, vEggAt.z / 0.76));
    vec3 w = d + 0.07 * sin(d.yzx * 6.0 + vec3(1.0, 2.3, 4.0)) + 0.062 * zig(d.zxy * 17.0 + d.yzx * 7.0) + 0.024 * zig(d.yzx * 41.0);
    float da = 9.0, db = 9.0;
    int a = 0, b = 0;
    for (int i = 0; i < ${N}; i++) {
      float k = distance(w, seeds[i]);
      if (k < da) { db = da; b = a; da = k; a = i; }
      else if (k < db) { db = k; b = i; }
    }
    return vec3(float(a), float(b), db - da);
  }
  ${THERMAL_GLSL}
`;

function teach(material, key, uniforms, { color, normal = '', light = '' }) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, thermalUniforms(), uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEggAt;\n#ifdef LAYERED\nattribute vec3 eggAt;\nattribute float deep;\nvarying float vDeep;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef LAYERED\nvEggAt = eggAt;\nvDeep = deep;\n#else\nvEggAt = position;\n#endif');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float only;\n#ifdef LAYERED\nvarying float vDeep;\n#endif\n${CELLS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 cell = shellCell();\nint ca = int(cell.x + 0.5);\nint cb = int(cell.y + 0.5);\n${color}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
      .replace(
        '#include <opaque_fragment>',
        `${light}
         float facing = clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
         outgoingLight = mix(outgoingLight, heatColor(48.0) * (0.55 + 0.45 * facing), thermal);
         #include <opaque_fragment>`
      );
  };
  material.customProgramCacheKey = () => key;
  return material;
}

const GLOW = /* glsl */ `
  float rimLight = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.2);
  outgoingLight += diffuseColor.rgb * vec3(1.0, 0.5, 0.26) * rimLight * 0.3;`;

function makeShell(uniforms, only) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#f6e6d0', roughness: 0.6, sheen: 0.35, sheenColor: '#fff3e2', side: THREE.DoubleSide });
  m.defines = { ...m.defines, LAYERED: '' };
  return teach(m, 'egg-shell-cells', { ...uniforms, only: { value: only } }, {
    color: /* glsl */ `
      if (only < -0.5 ? gone[ca] > 0.5 : abs(only - cell.x) > 0.5) discard;
      float broken = max(cracked[ca], cracked[cb]);
      vec3 d = normalize(vec3(vEggAt.x / 0.76, vEggAt.y, vEggAt.z / 0.76));
      if (only < -0.5) {
        float line = (1.0 - smoothstep(0.008, 0.024, cell.z)) * broken;
        // hairline cracks that run in from the big ones and fade out
        vec3 h = zig(d * vec3(15.0, 12.0, 14.0) + zig(d.zxy * 23.0) * 0.8 + cell.x);
        float hair = (1.0 - smoothstep(0.02, 0.055, abs(h.x + h.y + h.z))) * (1.0 - smoothstep(0.1, 0.3, cell.z)) * cracked[ca];
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.14, 0.09), max(line * 0.95, hair * 0.5));
        // the bright broken edge where the next piece has come off
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.98, 0.94), (1.0 - smoothstep(0.03, 0.06, cell.z)) * gone[cb]);
      }
      // the spot you hit: crushed in the middle, with short cracks shooting outward
      for (int i = 0; i < ${DENTS}; i++) {
        if (dents[i].w <= 0.0) continue;
        vec3 to = dents[i].xyz;
        float away = distance(d, to);
        if (away > 0.36) continue;
        vec3 t1 = normalize(cross(to, vec3(0.31, 0.2, 0.93)));
        float turn = atan(dot(d, cross(to, t1)), dot(d, t1));
        float ray = abs(fract(turn * 1.2732 + float(i) * 0.37 + 0.09 * zig(vec3(away * 60.0)).x) - 0.5) * away * 0.785;
        float reach = (0.2 + 0.12 * zig(vec3(floor(turn * 1.2732) * 3.1 + float(i))).x) * dents[i].w;
        float mark = (1.0 - smoothstep(0.003, 0.009, ray)) * (1.0 - smoothstep(reach * 0.6, reach, away));
        float ring = 1.0 - smoothstep(0.004, 0.011, abs(away - 0.07 * dents[i].w - 0.014 * zig(vec3(turn * 5.0)).x));
        float crush = (1.0 - smoothstep(0.02, 0.075, away)) * 0.4 * dents[i].w;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.14, 0.09), max(max(mark, ring) * 0.8, crush));
      }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.975, 0.93), step(0.05, vDeep)); // broken edges and the inside are paler
      if (only > -0.5) diffuseColor.rgb *= 0.8; // lying in full sun, they'd glow`,
    // each broken piece sits at its own slight angle, so it catches the light differently
    normal: /* glsl */ `
      vec3 tilt = fract(sin(vec3(cell.x * 12.9 + 1.0, cell.x * 78.2 + 2.0, cell.x * 37.7 + 3.0)) * 43758.5) - 0.5;
      normal = normalize(normal + tilt * 0.6 * cracked[ca]);`,
    light: GLOW,
  });
}

function makeBare(uniforms) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#fdfbf6', roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.12, side: THREE.DoubleSide });
  return teach(m, 'egg-bare', { ...uniforms, only: { value: -1 } }, {
    // a soft shadow along the edge of the shell that's still on
    color: 'diffuseColor.rgb *= 1.0 - 0.42 * (1.0 - smoothstep(0.0, 0.16, cell.z)) * gone[ca] * (1.0 - gone[cb]);',
    light: GLOW.replace('0.3;', '0.14;') + /* glsl */ `
      float band = (vEggAt.x + vEggAt.y * 0.55) / 0.32 - shine;
      outgoingLight += vec3(1.0, 0.97, 0.9) * exp(-band * band * 26.0) * 0.75;`,
  });
}

// Copies of a surface stacked inward, so that where it's broken you see a solid edge.
function thicken(triangles) {
  const position = [];
  const normal = [];
  const eggAt = [];
  const deep = [];
  for (let layer = 0; layer < LAYERS; layer++) {
    const k = layer / (LAYERS - 1);
    for (const { p, n } of triangles) {
      position.push(p.x - n.x * THICK * k, p.y - n.y * THICK * k, p.z - n.z * THICK * k);
      normal.push(n.x, n.y, n.z);
      eggAt.push(p.x, p.y, p.z);
      deep.push(k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('eggAt', new THREE.Float32BufferAttribute(eggAt, 3));
  g.setAttribute('deep', new THREE.Float32BufferAttribute(deep, 1));
  return g;
}

// One piece of geometry per cell: its triangles plus a margin. The shader trims the exact edge.
function makePieces() {
  const source = makeEggGeometry(SCALE, 0, Math.PI * 2, 64, 96).toNonIndexed();
  const corners = Array.from({ length: source.attributes.position.count }, (_, i) => ({
    p: new THREE.Vector3().fromBufferAttribute(source.attributes.position, i),
    n: new THREE.Vector3().fromBufferAttribute(source.attributes.normal, i),
  }));
  const lists = Array.from({ length: N }, () => new Set());
  corners.forEach(({ p }, i) => {
    const { a, b, gap } = nearest(directionOf(p));
    lists[a].add(Math.floor(i / 3));
    if (gap < 0.13) lists[b].add(Math.floor(i / 3));
  });
  const pieces = lists.map((tris, i) => {
    const out = seeds[i].clone();
    const center = new THREE.Vector3(out.x * 0.76, out.y, out.z * 0.76).multiplyScalar(SCALE);
    const geometry = thicken([...tris].flatMap((t) => corners.slice(t * 3, t * 3 + 3)));
    geometry.translate(-center.x, -center.y, -center.z); // eggAt keeps the original place
    return { geometry, center, out };
  });
  return { pieces, shellGeometry: thicken(corners) };
}

// Where pieces come to rest: spread out in two rings around the egg, one spot each.
const SPOTS = Array.from({ length: N }, (_, i) => {
  const outer = i % 5 > 1;
  const r = outer ? 0.83 : 0.63;
  const a = outer ? ((i - Math.floor(i / 5) * 2) / 18) * Math.PI * 2 : (((i % 5) + Math.floor(i / 5) * 2) / 12) * Math.PI * 2 + 0.2;
  return { a, r };
});
const plateY = (r) => (r < 0.62 ? 0.052 : r < 0.96 ? 0.052 + (r - 0.62) * 0.18 : 0.012);

// Shared, because the opened halves in Eggs.jsx wear the same bare egg white.
const uniforms = { seeds: { value: seeds }, cracked: { value: new Array(N).fill(0) }, gone: { value: new Array(N).fill(0) }, dents: { value: Array.from({ length: DENTS }, () => new THREE.Vector4()) }, shine: { value: 9 } };
export const bareEgg = makeBare(uniforms);
export const BARE_SCALE = BARE;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function Peel({ game }) {
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const egg = useRef();
  const roller = useRef();
  const shards = useRef([]);
  const crumbs = useRef();
  const { whole, hit, shell, shellGeometry, pieces, crumb } = useMemo(() => {
    const made = makePieces();
    return {
      shellGeometry: made.shellGeometry,
      crumb: {
        geometry: new THREE.TetrahedronGeometry(1).scale(1, 0.35, 1),
        material: new THREE.MeshStandardMaterial({ color: '#fbeedd', roughness: 0.6, side: THREE.DoubleSide }),
      },
      whole: makeEggGeometry(SCALE, 0, Math.PI * 2, 56, 80),
      hit: makeEggGeometry(SCALE * 1.1),
      shell: makeShell(uniforms, -1),
      pieces: made.pieces.map((piece, i) => ({ ...piece, material: makeShell(uniforms, i) })),
    };
  }, []);

  const c = useMemo(() => {
    const state = {
      phase: 'crack', // crack, peel, done
      crackAt: new Array(N).fill(Infinity),
      fly: new Array(N).fill(null),
      roll: 0,
      rollTo: 0,
      bump: 0,
      time: 0,
      auto: false,
      next: 0, // when the next piece may come off
      touched: false,
      last: null,
      readyAt: Infinity,
      taken: new Array(N).fill(false),
      dent: 0,
      turnAt: null, // when to roll the egg over
      dentAt: new Array(DENTS).fill(0),
      crumb: 0,
      crumbs: Array.from({ length: CRUMBS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0, spin: 0 })),
      spin: new THREE.Quaternion(),
      v: new THREE.Vector3(),
      box: new THREE.Object3D(),
    };
    state.reset = () => {
      Object.assign(state, { phase: 'crack', roll: 0, rollTo: 0, bump: 0, auto: false, next: 0, touched: false, last: null, readyAt: Infinity, dent: 0, turnAt: null });
      state.taken.fill(false);
      state.crumbs.forEach((o) => (o.life = 0));
      uniforms.dents.value.forEach((d) => d.set(0, 0, 0, 0));
      uniforms.shine.value = 9;
      state.crackAt.fill(Infinity);
      state.fly.fill(null);
      uniforms.cracked.value.fill(0);
      uniforms.gone.value.fill(0);
    };
    return state;
  }, []);
  game.peel = c;

  const buzz = (ms) => !game.audio?.muted && navigator.vibrate?.(ms); // phones that can, do

  // Little bits that jump off where the shell breaks.
  const scatter = (where, normal, count, push) => {
    for (let k = 0; k < count; k++) {
      const o = c.crumbs[c.crumb++ % CRUMBS];
      o.life = 2.6 + Math.random() * 1.5;
      o.p.copy(where);
      o.v.copy(normal).multiplyScalar(0.5 + Math.random() * 0.9);
      o.v.x += (Math.random() - 0.5) * 1.3 + push.x * 0.8;
      o.v.y = 0.9 + Math.random() * 1.1;
      o.v.z += (Math.random() - 0.5) * 1.3 + push.z * 0.8;
      o.s = 0.006 + Math.random() * 0.012;
      o.spin = Math.random() * 6;
    }
  };
  const NONE = useMemo(() => new THREE.Vector3(), []);

  const crack = (d) => {
    c.touched = true;
    c.bump = 1;
    game.audio?.crack();
    buzz(12);
    const slot = c.dent++ % DENTS;
    uniforms.dents.value[slot].set(d.x, d.y, d.z, 0.001);
    c.dentAt[slot] = c.time;
    const spot = new THREE.Vector3(d.x * 0.76, d.y, d.z * 0.76).multiplyScalar(SCALE).applyMatrix4(roller.current.matrixWorld);
    scatter(spot, d.clone().transformDirection(roller.current.matrixWorld), 6, NONE);
    seeds.forEach((seed, i) => {
      const away = seed.angleTo(d);
      if (away < (Math.abs(seed.y) >= TIP ? TAP * 1.35 : TAP)) c.crackAt[i] = Math.min(c.crackAt[i], c.time + away * 0.14);
    });
    // every tap does something: the closest unbroken spot always goes too
    let near = -1;
    seeds.forEach((seed, i) => {
      if (c.crackAt[i] === Infinity && (near < 0 || seed.angleTo(d) < seeds[near].angleTo(d))) near = i;
    });
    if (near >= 0) c.crackAt[near] = c.time + 0.13;
    const left = c.crackAt.filter((t) => t === Infinity).length;
    if (left <= 2 && c.readyAt === Infinity) {
      c.crackAt.forEach((t, i) => t === Infinity && (c.crackAt[i] = c.time + 0.2));
      c.readyAt = c.time + 0.55;
    }
  };

  // Take piece i off. It hinges up the way you're swiping, lets go, and lands on a free spot.
  const pull = (i, swipeDir) => {
    if (c.fly[i] || c.phase !== 'peel') return;
    const { center, out } = pieces[i];
    const from = center.clone().applyMatrix4(roller.current.matrixWorld);
    const q = roller.current.getWorldQuaternion(new THREE.Quaternion());
    const normal = out.clone().applyQuaternion(q);
    const dir = (swipeDir ?? new THREE.Vector3(normal.x || 0.1, 0, normal.z)).clone();
    dir.addScaledVector(normal, -dir.dot(normal)); // along the surface
    if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0);
    dir.normalize();

    // the free spot closest to where it was thrown
    const toward = Math.atan2(dir.z * 0.9 + normal.z * 0.6, dir.x * 0.9 + normal.x * 0.6);
    let spot = -1;
    SPOTS.forEach(({ a }, k) => {
      if (!c.taken[k] && (spot < 0 || Math.abs(wrap(a - toward)) < Math.abs(wrap(SPOTS[spot].a - toward)))) spot = k;
    });
    c.taken[spot] = true;
    const a = SPOTS[spot].a + (Math.random() - 0.5) * 0.12;
    const rest = SPOTS[spot].r + (Math.random() - 0.5) * 0.05;
    const domeUp = Math.random() < 0.6;
    const to = new THREE.Vector3(PLATE[0] + Math.cos(a) * rest, plateY(rest) + (domeUp ? 0.036 : 0.014), PLATE[2] + Math.sin(a) * rest);
    const up = new THREE.Vector3((Math.random() - 0.5) * 0.24, domeUp ? 1 : -1, (Math.random() - 0.5) * 0.24).normalize();
    const flat = new THREE.Quaternion().setFromUnitVectors(normal, up).multiply(q);
    c.fly[i] = {
      lift: still ? 1 : 0,
      t: still ? 1 : 0,
      from, to, q, flat,
      pivot: from.clone().addScaledVector(dir, 0.085),
      hinge: new THREE.Vector3().crossVectors(dir.clone().negate(), normal).normalize(),
      start: from.clone(),
      startQ: q.clone(),
      axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
      turns: 4 + Math.random() * 5,
      high: 0.2 + Math.random() * 0.18,
    };
    uniforms.gone.value[i] = 1;
    c.bump = Math.max(c.bump, 0.35);
    scatter(from, normal, 3, dir);
    buzz(6);
    game.audio?.peel(c.fly.filter(Boolean).length / N);
    if (c.fly.every(Boolean)) {
      c.phase = 'done';
      c.readyAt = c.time + (still ? 0.3 : 1.05);
      c.doneAt = c.time + 0.22;
      game.audio?.clean();
    }
  };

  game.peelForMe = () => {
    c.auto = true;
    c.touched = true;
  };

  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 1 / 30);
    const e = game.eggs[game.focus];
    const active = game.step === 'peel' && e?.state === 'plated' && !e.peeled;
    egg.current.visible = active;
    c.time += dt;

    if (active) {
      if (c.phase === 'crack' && c.time > c.readyAt) {
        c.phase = 'peel';
        c.readyAt = Infinity;
      }
      if (c.phase === 'done' && c.time > c.readyAt) {
        e.peeled = true; // the guide moves on, and Eggs.jsx takes over drawing it
      }
      const wants = (i) => (c.phase === 'crack' ? c.crackAt[i] === Infinity : !c.fly[i]);

      if (c.auto && !game.moving && c.time > c.next) {
        const i = seeds.findIndex((_, k) => wants(k) && Math.abs(wrap(Math.atan2(seeds[k].x, seeds[k].z) + c.roll)) < 1.3);
        if (i >= 0) {
          if (c.phase === 'crack') crack(seeds[i]);
          else pull(i);
          c.next = c.time + (c.phase === 'crack' ? 0.24 : 0.075);
        }
      }

      // the last bits at the tips drop off by themselves
      if (c.phase === 'peel' && !c.auto && c.time > c.next + 0.12) {
        const left = seeds.map((_, i) => i).filter((i) => !c.fly[i]);
        if (left.length <= 4 && left.every((i) => Math.abs(seeds[i].y) > 0.5)) {
          pull(left[0]);
          c.next = c.time;
        }
      }

      // Nothing left to do on this side: roll the egg to where there is.
      if (c.phase !== 'done') {
        let best = null;
        // the tips of the egg can be reached from any side, so they only count when nothing else is left
        const reach = c.phase === 'peel' ? 0.5 : TIP;
        const middle = seeds.some((seed, i) => Math.abs(seed.y) < reach && wants(i));
        for (let i = 0; i < N; i++) {
          if (!wants(i) || (middle && Math.abs(seeds[i].y) >= reach)) continue;
          const away = wrap(Math.atan2(seeds[i].x, seeds[i].z) + c.rollTo);
          if (best === null || Math.abs(away) < Math.abs(best)) best = away;
        }
        // wait a moment first, so you see the dent you just made
        const far = c.phase === 'crack' ? 0.75 : 0.6;
        if (best !== null && Math.abs(best) > far) {
          c.turnAt ??= c.time + (c.phase === 'crack' ? 0.4 : 0.1);
          if (c.time > c.turnAt) {
            c.rollTo -= best + Math.sign(best) * 0.3;
            c.turnAt = null;
          }
        } else c.turnAt = null;
      }
      c.roll += (c.rollTo - c.roll) * (still ? 1 : 1 - Math.exp(-dt * 6));
      c.bump *= Math.exp(-dt * 13);

      egg.current.position.copy(e.pos);
      egg.current.position.y -= c.bump * 0.018;
      // all clean: a happy little hop, and a gleam runs across it
      const k = c.phase === 'done' && !still ? THREE.MathUtils.clamp((c.time - c.doneAt) / 0.5, 0, 1) : 0;
      const hop = Math.sin(Math.PI * k);
      egg.current.position.y += hop * 0.11;
      uniforms.shine.value = c.phase === 'done' && !still ? -2 + ((c.time - c.doneAt) / 0.7) * 4 : 9;
      egg.current.quaternion.setFromEuler(new THREE.Euler(-1.55, 0, Math.sin(c.time * 46) * c.bump * 0.05));
      egg.current.scale.set(1 + c.bump * 0.035 - hop * 0.04, 1 + c.bump * 0.02, 1 - c.bump * 0.06 + hop * 0.06);
      roller.current.rotation.y = c.roll;
      egg.current.updateMatrixWorld();
    }

    for (let i = 0; i < N; i++) {
      const k = THREE.MathUtils.clamp((c.time - c.crackAt[i]) / 0.07, 0, 1);
      uniforms.cracked.value[i] = k;
    }
    for (let i = 0; i < DENTS; i++) {
      const d = uniforms.dents.value[i];
      if (d.w > 0) d.w = Math.min(1, 0.35 + (c.time - c.dentAt[i]) / 0.09);
    }

    // --- pieces in the air and on the plate ---
    const showing = ['peel', 'open', 'result'].includes(game.step);
    for (let i = 0; i < N; i++) {
      const mesh = shards.current[i];
      const f = c.fly[i];
      mesh.visible = Boolean(f && showing);
      if (!f || !showing || f.settled) continue;
      if (f.lift < 1) {
        // the near edge comes up first, like opening a lid
        f.lift = Math.min(1, f.lift + dt / LIFT);
        const angle = 1.05 * f.lift * (2 - f.lift);
        c.spin.setFromAxisAngle(f.hinge, angle);
        mesh.position.copy(f.start).sub(f.pivot).applyQuaternion(c.spin).add(f.pivot);
        mesh.quaternion.copy(c.spin).multiply(f.startQ);
        f.from.copy(mesh.position);
        f.q.copy(mesh.quaternion);
        mesh.scale.setScalar(1);
        continue;
      }
      f.t = Math.min(1, f.t + dt / FLIGHT);
      mesh.position.lerpVectors(f.from, f.to, f.t);
      mesh.position.y += Math.sin(Math.PI * f.t) * f.high;
      mesh.quaternion.slerpQuaternions(f.q, f.flat, Math.min(1, f.t * 1.15));
      mesh.quaternion.premultiply(c.spin.setFromAxisAngle(f.axis, f.turns * (1 - f.t) * f.t * 2.4));
      mesh.scale.setScalar(1 - 0.16 * f.t); // a touch smaller on the plate, so there's room for all of them
      if (f.t === 1) f.settled = true;
    }

    let n = 0;
    for (const o of c.crumbs) {
      if (o.life <= 0 || !showing) continue;
      o.life -= dt;
      const r = Math.hypot(o.p.x - PLATE[0], o.p.z - PLATE[2]);
      const floor = plateY(r) + 0.006;
      if (o.p.y > floor || o.v.y > 0) {
        o.v.y -= 7 * dt;
        o.p.addScaledVector(o.v, dt);
        o.spin += dt * 9;
        if (o.p.y <= floor) {
          o.p.y = floor;
          o.v.set(0, 0, 0);
        }
      }
      c.box.position.copy(o.p);
      c.box.rotation.set(o.spin, o.spin * 0.7, 0);
      c.box.scale.setScalar(o.s * Math.min(1, o.life * 2));
      c.box.updateMatrix();
      crumbs.current.setMatrixAt(n++, c.box.matrix);
    }
    crumbs.current.count = n;
    crumbs.current.instanceMatrix.needsUpdate = true;
  });

  const at = (ev) => {
    const local = roller.current.worldToLocal(ev.point.clone());
    return directionOf(local);
  };
  const swipe = (ev) => {
    const d = at(ev);
    const dir = c.last ? d.clone().sub(c.last).transformDirection(roller.current.matrixWorld) : null;
    // fill in between two pointer positions, so a quick swipe doesn't skip pieces
    const steps = c.last ? 4 : 1;
    for (let k = 1; k <= steps; k++) {
      const p = c.last ? c.last.clone().lerp(d, k / steps).normalize() : d;
      if (c.time < c.next) break;
      let i = nearest(p).a;
      if (c.fly[i]) {
        // already bare here: take the closest piece that's within a finger's reach
        i = -1;
        seeds.forEach((seed, n) => {
          if (!c.fly[n] && seed.angleTo(p) < 0.62 && (i < 0 || seed.angleTo(p) < seeds[i].angleTo(p))) i = n;
        });
      }
      if (i >= 0) {
        pull(i, dir);
        c.next = c.time + 0.06;
      }
    }
    c.last = d;
  };

  return (
    <>
      <group ref={egg} visible={false}>
        <group ref={roller}>
          <mesh geometry={whole} material={bareEgg} scale={BARE} receiveShadow />
          <mesh geometry={shellGeometry} material={shell} castShadow receiveShadow />
          <mesh
            geometry={hit}
            visible={false}
            onPointerDown={(ev) => {
              if (!egg.current.visible || game.moving || c.auto) return;
              ev.stopPropagation();
              c.last = null;
              if (c.phase === 'crack') crack(at(ev));
              else swipe(ev);
            }}
            onPointerMove={(ev) => {
              if (!egg.current.visible || c.phase !== 'peel' || c.auto) return;
              if (ev.buttons) swipe(ev);
              else c.last = null;
            }}
            onPointerOut={() => (c.last = null)}
          />
        </group>
      </group>
      <instancedMesh ref={crumbs} args={[crumb.geometry, crumb.material, CRUMBS]} frustumCulled={false} castShadow />
      {pieces.map((piece, i) => (
        <mesh key={i} ref={(o) => (shards.current[i] = o)} geometry={piece.geometry} material={piece.material} visible={false} castShadow />
      ))}
    </>
  );
}

import { CAPACITY, pourMedal } from './cooking.js';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { FLOOR_Y, POT_H, POT_Y, SURFACE_Y, WATER_Y } from './dims.js';
import { H, MID, pourTilt, SPOUT as LIP, waterLevel } from './jugwater.js';

// A glass jug you pick up and pour from. The water inside stays level when the
// jug tips, sloshes when you move it, and leaves as a falling stream that fills
// the pot.

const SPOUT = new THREE.Vector3(LIP.x, LIP.y, 0);
const OVER = POT_Y + POT_H + 0.82; // height of the jug's middle while pouring
const POUR_SECONDS = 4;
const GRAVITY = 7;
const SEG = 34;
const INSIDE = 5; // the first rings lie inside the jug, sliding over the lip
const AROUND = 16;
const DRIPS = 5;

// Pull the rim out into a pouring lip on the -x side.
function addLip(geometry) {
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.2) continue;
    const k = THREE.MathUtils.smoothstep(p.getY(i), 0.62, H) * Math.pow(Math.max(0, -x / r), 9);
    p.setX(i, x - 0.21 * k);
    p.setZ(i, z * (1 - 0.25 * k));
  }
  geometry.computeVertexNormals();
  geometry.translate(0, -MID, 0);
  return geometry;
}
const lathe = (pts) => addLip(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 96));

const vertex = /* glsl */ `
  varying vec3 vN;
  varying vec3 vW;
  void main() {
    vN = normalize(mat3(modelMatrix) * normal);
    vW = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }`;

function makeGlass(side, strength) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side,
    vertexShader: vertex,
    fragmentShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vW;
      void main() {
        vec3 ray = normalize(vW - cameraPosition);
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        float edge = pow(clamp(1.0 - abs(dot(n, ray)), 0.0, 1.0), 2.2);
        // the same four-pane window the pot reflects
        vec3 r = reflect(ray, n);
        vec3 at = normalize(vec3(-5.2, 0.5, 2.2));
        vec2 q = vec2(dot(r, normalize(vec3(0.39, 0.0, 0.92))), r.y - 0.12) / max(dot(r, at), 0.05);
        vec2 pane = smoothstep(vec2(0.02), vec2(0.035), abs(q)) * (1.0 - smoothstep(vec2(0.17), vec2(0.19), abs(q)));
        float glint = pane.x * pane.y * step(0.3, dot(r, at)) * (gl_FrontFacing ? 1.0 : 0.0);
        gl_FragColor = vec4(mix(vec3(0.78, 0.97, 1.0), vec3(1.2, 1.12, 1.0), glint), (0.05 + 0.62 * edge) * ${strength.toFixed(2)} + glint * 0.5);
      }`,
  });
}

// Everything above the water line is thrown away. Where you then see the inside
// of the far wall, you are looking through the surface, so paint it as surface.
function makeLiquid(side, uniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side,
    uniforms,
    vertexShader: vertex,
    fragmentShader: /* glsl */ `
      uniform vec3 level;
      uniform vec3 up;
      varying vec3 vN;
      varying vec3 vW;
      void main() {
        float d = dot(vW - level, up);
        if (d > 0.0) discard;
        float line = smoothstep(-0.028, -0.006, d);
        if (gl_FrontFacing) {
          vec3 ray = normalize(vW - cameraPosition);
          float edge = pow(clamp(1.0 - abs(dot(normalize(vN), ray)), 0.0, 1.0), 1.6);
          vec3 c = mix(vec3(0.2, 0.62, 0.72), vec3(0.06, 0.36, 0.46), edge);
          gl_FragColor = vec4(mix(c, vec3(0.85, 1.0, 1.0), line), mix(0.42 + 0.3 * edge, 0.85, line));
        } else gl_FragColor = vec4(mix(vec3(0.36, 0.8, 0.86), vec3(0.85, 1.0, 1.0), line), 0.62);
      }`,
  });
}

// Falling water. Its pattern is tied to the moment each bit left the jug, so it
// travels and stretches with the water instead of sliding over it.
function makeStream() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 } },
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      attribute vec2 along; // angle around the stream (0 to 1), seconds since it left the lip
      varying vec3 vN;
      varying vec3 vW;
      varying vec2 vAlong;
      void main() {
        vN = normalize(normal);
        vW = position;
        vAlong = along;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec3 vN;
      varying vec3 vW;
      varying vec2 vAlong;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        vec3 ray = normalize(vW - cameraPosition);
        vec3 n = normalize(vN);
        float left = time - vAlong.y; // when this bit of water left the jug
        // soft dents in the surface, which is what makes the light wander
        float a = noise(vec2(n.z * 2.6 + 7.0, left * 9.0));
        float b = noise(vec2(n.z * 5.0 + 31.0, left * 17.0));
        n = normalize(n + vec3(0.0, a - 0.5, (b - 0.5) * 1.1) * 0.55);
        float facing = clamp(abs(dot(n, ray)), 0.0, 1.0);
        float edge = pow(1.0 - facing, 2.0);
        vec3 bounce = reflect(ray, n);
        float window = smoothstep(0.72, 0.93, dot(bounce, normalize(vec3(-0.62, 0.45, 0.64))));
        float sky = smoothstep(0.55, 0.95, dot(bounce, normalize(vec3(0.5, 0.75, 0.42))));
        vec3 c = mix(vec3(0.4, 0.78, 0.86), vec3(0.03, 0.3, 0.42), min(1.0, edge * 1.5));
        c = mix(c, vec3(1.25, 1.3, 1.3), max(window, sky * 0.5));
        gl_FragColor = vec4(c, clamp(0.5 + 0.6 * edge + 0.7 * max(window, sky * 0.5), 0.0, 0.95));
      }`,
  });
}

function buildParts() {
  const level = { level: { value: new THREE.Vector3() }, up: { value: new THREE.Vector3(0, 1, 0) } };
  const bend = new THREE.CatmullRomCurve3([[0.47, 0.96], [0.72, 0.98], [0.87, 0.8], [0.84, 0.5], [0.66, 0.31], [0.44, 0.28]].map(([x, y]) => new THREE.Vector3(x, y - MID, 0)));
  const flow = new THREE.BufferGeometry();
  flow.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * AROUND * 3), 3));
  flow.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((SEG + 1) * AROUND * 3), 3));
  flow.setAttribute('along', new THREE.BufferAttribute(new Float32Array((SEG + 1) * AROUND * 2), 2));
  const index = [];
  for (let i = 0; i < SEG; i++) {
    for (let j = 0; j < AROUND; j++) {
      const a = i * AROUND + j;
      const b = i * AROUND + ((j + 1) % AROUND);
      index.push(a, a + AROUND, b, b, a + AROUND, b + AROUND);
    }
  }
  flow.setIndex(index);
  return {
    level,
    flow,
    glass: lathe([[0.02, 0], [0.4, 0], [0.445, 0.04], [0.465, 0.3], [0.485, 0.7], [0.493, 0.9], [0.5, H]]),
    liquid: lathe([[0.001, 0.085], [0.39, 0.085], [0.42, 0.12], [0.44, 0.3], [0.46, 0.7], [0.468, 0.9], [0.475, H - 0.01]]),
    rim: addLip(new THREE.TorusGeometry(0.5, 0.024, 12, 96).rotateX(Math.PI / 2).translate(0, H, 0)),
    foot: new THREE.CylinderGeometry(0.41, 0.43, 0.06, 64).translate(0, 0.03 - MID, 0),
    handle: new THREE.TubeGeometry(bend, 48, 0.062, 14),
    back: makeGlass(THREE.BackSide, 0.7),
    front: makeGlass(THREE.FrontSide, 1),
    liquidBack: makeLiquid(THREE.BackSide, level),
    liquidFront: makeLiquid(THREE.FrontSide, level),
    blue: new THREE.MeshPhysicalMaterial({ color: '#2a63b0', roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.12 }),
    ink: new THREE.MeshBasicMaterial({ color: '#f6fbff', transparent: true, opacity: 0.9 }),
    water: makeStream(),
    drip: new THREE.MeshPhysicalMaterial({ color: '#c9eef1', roughness: 0.03, clearcoat: 1, transparent: true, opacity: 0.8 }),
  };
}

export function Jug({ game }) {
  const { camera, gl, size, pointer } = useThree();
  const group = useRef();
  const stream = useRef();
  const drips = useRef([]);
  const tall = size.width / size.height < 1.1;
  const parts = useMemo(buildParts, []);
  const s = useMemo(
    () => ({
      mode: 'home', // home, held or auto
      pos: null,
      vel: new THREE.Vector3(),
      tilt: 0,
      away: game.step === 'pour' || (game.step === 'start' && !tall) ? 0 : 1,
      grab: new THREE.Vector3(),
      slosh: new THREE.Vector2(),
      sloshV: new THREE.Vector2(),
      head: 0, // the stream runs from tail to head, in seconds of falling
      tail: 0,
      supply: 0, // how much water is in the stream
      sent: 0, flight: [], helped: false,
      drips: Array.from({ length: DRIPS }, () => ({ wait: 0, on: false, p: new THREE.Vector3(), v: 0 })),
      center: Array.from({ length: SEG + 1 }, () => new THREE.Vector3()),
      t1: new THREE.Vector3(),
      spatter: 0,
      ray: new THREE.Raycaster(),
      t: new THREE.Vector3(),
      pull: new THREE.Vector3(),
      tip: new THREE.Vector3(),
    }),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const home = () => (tall ? s.t.set(0.82, MID, 2.2) : s.t.set(2.3, MID, 0.85));
  const onPlane = (out) => {
    s.ray.setFromCamera(pointer, camera);
    const { origin, direction } = s.ray.ray;
    return out.copy(origin).addScaledVector(direction, (0.1 - origin.z) / direction.z);
  };

  useEffect(() => {
    game.pour = () => {
      if (s.mode === 'home' && !game.pourResult && s.sent < 0.02) {
        s.mode = 'auto';
        s.helped = true;
      }
    };
    // the player decides when it's at the line; then it's judged
    game.donePour = () => {
      if (s.sent > 0.02 && !game.pourResult) s.finishing = true;
    };
    const release = () => {
      if (s.mode !== 'held') return;
      s.mode = 'home';
      gl.domElement.style.cursor = '';
    };
    window.addEventListener('blur', release);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('blur', release);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  });

  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 1 / 30);
    const t = clock.elapsedTime;
    if (!s.pos) s.pos = home().clone();
    const wanted = game.step === 'pour' || (game.step === 'start' && !tall);
    s.away += ((wanted || s.mode !== 'home' ? 0 : 1) - s.away) * (1 - Math.exp(-dt * (wanted ? 4 : 2.2)));
    group.current.visible = s.away < 0.97;
    game.jug = s;
    // --- where it wants to be ---
    const target = home();
    if (s.mode === 'auto') {
      target.set(0.85, OVER, 0.1);
      if (s.pos.y < OVER - 0.5) target.x = Math.max(s.pos.x, 1.9); // up first, then across
    } else if (s.mode === 'held') {
      onPlane(target).sub(s.grab);
      target.x = THREE.MathUtils.clamp(target.x, 0.55, 3.4);
      const floor = THREE.MathUtils.lerp(OVER, MID + 0.12, THREE.MathUtils.smoothstep(target.x, 1.75, 2.3));
      target.y = THREE.MathUtils.clamp(target.y, floor, OVER + 0.5);
    } else if (tall) {
      // On a phone the jug lives in front of the burner. Clear the near rim
      // along z so the desktop x constraint cannot push it off screen.
      target.y = Math.max(target.y, OVER * (1 - THREE.MathUtils.smoothstep(s.pos.z, 0.55, 1.85)));
    } else {
      // on the way back, stay high until it's clear of the pot
      target.y = Math.max(target.y, OVER * (1 - THREE.MathUtils.smoothstep(s.pos.x, 1.4, 2.1)));
      if (target.y > 1) target.x = 2.3;
    }
    const held = s.mode === 'held';
    s.vel.addScaledVector(s.pull.copy(target).sub(s.pos), (held ? 150 : 34) * dt).multiplyScalar(Math.exp(-(held ? 18 : 9) * dt));
    s.pos.addScaledVector(s.vel, dt);

    // --- tipping: starts over the pot, and an emptier jug has to tip further ---
    const left = 1 - s.sent / CAPACITY;
    const pours = pourTilt(left);
    const near = s.mode === 'home' ? 0 : (1 - THREE.MathUtils.smoothstep(s.pos.x, 1.3, 1.95)) * THREE.MathUtils.smoothstep(s.pos.y, OVER - 0.5, OVER - 0.12);
    const strength = 1 - THREE.MathUtils.smoothstep(s.pos.x, 0.65, 1.38);
    const extra = (0.035 + 0.15 * strength) * (1 + s.sent ** 3);
    s.tilt += (near * (pours + extra) - s.tilt) * (1 - Math.exp(-dt * 7));
    const limit = s.mode === 'auto' ? 1 : CAPACITY;
    const rate = 1;
    const flow = near && s.sent < limit ? rate * THREE.MathUtils.clamp((s.tilt - pours) / 0.15, 0, 1) : 0;
    group.current.position.set(s.pos.x + s.away * 6, s.pos.y, s.pos.z);
    group.current.rotation.set(0, 0, s.tilt - THREE.MathUtils.clamp(s.vel.x * 0.035, -0.12, 0.12));
    group.current.updateMatrixWorld();

    // --- slosh: the surface swings like a pendulum when the jug speeds up or stops ---
    s.sloshV.x += ((s.vel.x * 0.16 - s.slosh.x) * 90 - s.sloshV.x * 3.2) * dt;
    s.sloshV.y += ((s.vel.z * 0.12 - s.slosh.y) * 90 - s.sloshV.y * 3.2) * dt;
    s.slosh.addScaledVector(s.sloshV, dt);
    s.slosh.x = THREE.MathUtils.clamp(s.slosh.x, -0.3, 0.3);
    s.slosh.y = THREE.MathUtils.clamp(s.slosh.y, -0.3, 0.3);
    s.tip.copy(SPOUT).applyMatrix4(group.current.matrixWorld);
    // the real height of what's left, or far below everything once it's empty
    parts.level.level.value.copy(group.current.position).y += waterLevel(left, group.current.rotation.z) ?? -9;
    parts.level.up.value.set(s.slosh.x * (1 - 0.8 * flow), 1, s.slosh.y * (1 - 0.8 * flow)).normalize();

    // --- the stream ---
    const top = POT_Y + WATER_Y.value;
    const OUT = 0.42; // sideways speed as it leaves the lip
    const DOWN = 0.3; // it's already sliding downhill by then
    const drop = Math.max(0.05, s.tip.y - top);
    const fall = (Math.sqrt(DOWN * DOWN + 2 * GRAVITY * drop) - DOWN) / GRAVITY;
    if (flow > 0.02) {
      s.sent = Math.min(limit, s.sent + dt * flow / POUR_SECONDS);
      s.flight.push({ arrival: t + fall, volume: s.sent });
      if (s.tail > 0) s.head = s.tail = 0;
      s.head = Math.min(fall, s.head + dt);
    } else if (s.head > 0) {
      // the jug stopped: the end of the stream lets go and falls too, and a few drops follow
      if (s.tail === 0) s.drips.forEach((d, i) => Object.assign(d, { wait: 0.05 + i * i * 0.035 + Math.random() * 0.04, on: false }));
      s.head = Math.min(fall, s.head + dt);
      s.tail += dt;
      if (s.tail >= s.head) s.head = s.tail = 0;
    }
    s.supply += (0.0045 + 0.0125 * flow - s.supply) * (1 - Math.exp(-dt * 6));
    const landing = s.head > 0 && s.head >= fall - 0.001;
    stream.current.visible = s.head > 0.005;
    parts.water.uniforms.time.value = t;
    if (stream.current.visible) {
      const pos = parts.flow.attributes.position;
      const nor = parts.flow.attributes.normal;
      const along = parts.flow.attributes.along;
      const attached = s.tail === 0;
      const timeAt = (i) => (i <= INSIDE && attached ? 0 : THREE.MathUtils.lerp(s.tail, s.head, attached ? (i - INSIDE) / (SEG - INSIDE) : i / SEG));
      for (let i = 0; i <= SEG; i++) {
        const p = s.center[i];
        if (i < INSIDE && attached) {
          // lying on the spout, coming from the water in the jug
          const k = (INSIDE - i) / INSIDE;
          p.set(s.tip.x + 0.2 * k, s.tip.y + 0.012 + 0.02 * k, s.tip.z);
        } else {
          const time = timeAt(i);
          const sway = 0.012 * Math.sin((t - time) * 13) * Math.min(1, time * 3);
          p.set(s.tip.x - OUT * time, s.tip.y + 0.012 - DOWN * time - 0.5 * GRAVITY * time * time, s.tip.z + sway);
        }
      }
      for (let i = 0; i <= SEG; i++) {
        const time = timeAt(i);
        const p = s.center[i];
        const along1 = s.t1.copy(s.center[Math.min(SEG, i + 1)]).sub(s.center[Math.max(0, i - 1)]).normalize();
        const nx = -along1.y; // across the stream, in the plane it falls in
        const ny = along1.x;
        // the faster it falls, the thinner it gets, because the same water is spread over more length
        const area = s.supply / Math.hypot(OUT, DOWN + GRAVITY * time);
        const ends = (attached ? Math.min(1, 0.35 + i / INSIDE) : Math.min(1, i / 5)) * (landing ? 1 : Math.min(1, (SEG - i) / 4));
        const r = Math.sqrt(area / Math.PI) * ends * (1 + 0.07 * Math.sin((t - time) * 21) * Math.min(1, time * 4));
        // a wide sheet at the lip that draws itself into a round rope
        const flat = 1 + 0.95 * Math.exp(-time * 7);
        for (let j = 0; j < AROUND; j++) {
          const a = (j / AROUND) * Math.PI * 2;
          const c = Math.cos(a);
          const q = Math.sin(a);
          const k = i * AROUND + j;
          pos.setXYZ(k, p.x + (nx * c * r) / flat, p.y + (ny * c * r) / flat, p.z + q * r * flat);
          const l = Math.hypot(c * flat, q / flat) || 1;
          nor.setXYZ(k, (nx * c * flat) / l, (ny * c * flat) / l, q / flat / l);
          along.setXY(k, j / AROUND, time);
        }
      }
      pos.needsUpdate = true;
      nor.needsUpdate = true;
      along.needsUpdate = true;
    }
    s.drips.forEach((d, i) => {
      const mesh = drips.current[i];
      if (d.wait > 0 && (d.wait -= dt) <= 0 && s.tilt > 0.5 && s.tip.x < 0.8) {
        d.on = true;
        d.v = DOWN;
        d.p.copy(s.tip);
      }
      if (d.on) {
        d.v += GRAVITY * dt;
        d.p.y -= d.v * dt;
        d.p.x -= 0.16 * dt;
        if (d.p.y < top) {
          d.on = false;
          game.spatter(d.p.x, d.p.z);
        }
        mesh.position.copy(d.p);
        mesh.scale.set(1, 1 + Math.min(0.7, d.v * 0.2), 1);
      }
      mesh.visible = d.on;
    });
    if (landing) {
      const x = s.tip.x - OUT * fall;
      s.spatter += dt * (14 + 22 * flow);
      while (s.spatter > 1) {
        s.spatter -= 1;
        game.spatter(x + (Math.random() - 0.5) * 0.12, s.tip.z + (Math.random() - 0.5) * 0.12);
      }
    }
    while (s.flight.length && s.flight[0].arrival <= t) {
      const { volume } = s.flight.shift();
      if (volume > 1.06 && !s.spilled) {
        game.spill();
        game.audio?.splash(0.45);
        s.spilled = true;
      }
      game.fill = Math.min(1, volume);
      game.level = volume; // the real amount, past the line too
      // the surface shows the real amount, so you can see it pass the line
      WATER_Y.value = THREE.MathUtils.lerp(FLOOR_Y + 0.006, SURFACE_Y, volume);
    }
    if (s.sent >= limit && s.mode !== 'home') {
      s.mode = 'home';
      gl.domElement.style.cursor = '';
    }
    if (s.mode === 'home' && !s.flight.length && !game.pourResult && (s.finishing || (s.helped && s.sent >= 1))) {
      game.pourResult = pourMedal(s.sent, s.helped);
    }
    // after the judging, the rest of the recipe uses a pot filled to the line
    if (game.pourResult && game.step !== 'pour' && game.fill !== 1) {
      game.fill = 1;
      WATER_Y.value = SURFACE_Y;
    }
    game.pouring = landing ? Math.max(0.35, flow) : 0;
  });

  const grab = (e) => {
    if (game.step !== 'pour' || game.moving || s.mode !== 'home' || s.finishing || game.pourResult || s.sent >= CAPACITY) return;
    e.stopPropagation();
    gl.domElement.setPointerCapture?.(e.pointerId);
    gl.domElement.style.cursor = 'grabbing';
    game.audio?.press();
    onPlane(s.grab).sub(s.pos);
    s.grab.set(THREE.MathUtils.clamp(s.grab.x, -0.4, 0.4), THREE.MathUtils.clamp(s.grab.y, -0.4, 0.4), 0);
    s.mode = 'held';
  };

  return (
    <>
      <group ref={group}>
        <mesh geometry={parts.foot} material={parts.blue} castShadow />
        <mesh geometry={parts.handle} material={parts.blue} castShadow />
        <mesh geometry={parts.glass} material={parts.back} renderOrder={21} />
        <mesh geometry={parts.liquid} material={parts.liquidBack} renderOrder={22} />
        <mesh geometry={parts.liquid} material={parts.liquidFront} renderOrder={23} />
        <mesh geometry={parts.glass} material={parts.front} renderOrder={24} castShadow />
        <mesh geometry={parts.rim} material={parts.front} renderOrder={25} />
        {[0.28, 0.46, 0.64, 0.82].map((y, i) => (
          <mesh key={y} position={[0, y - MID, 0]} rotation-x={Math.PI / 2} rotation-z={1.28} material={parts.ink} renderOrder={26}>
            <torusGeometry args={[0.472 + y * 0.022, 0.008, 6, 20, i % 2 ? 0.5 : 0.3]} />
          </mesh>
        ))}
        <mesh
          visible={false}
          onPointerDown={grab}
          onPointerOver={() => game.step === 'pour' && s.mode === 'home' && (gl.domElement.style.cursor = 'grab')}
          onPointerOut={() => s.mode === 'home' && (gl.domElement.style.cursor = '')}
        >
          <cylinderGeometry args={[0.72, 0.62, 1.35, 12]} />
        </mesh>
      </group>
      {Array.from({ length: DRIPS }, (_, i) => (
        <mesh key={i} ref={(o) => (drips.current[i] = o)} material={parts.drip} visible={false} renderOrder={27}>
          <sphereGeometry args={[0.02 + (i % 3) * 0.004, 14, 10]} />
        </mesh>
      ))}
      <mesh ref={stream} geometry={parts.flow} material={parts.water} frustumCulled={false} renderOrder={27} visible={false} />
    </>
  );
}

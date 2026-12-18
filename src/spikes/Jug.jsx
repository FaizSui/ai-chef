import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { FLOOR_Y, POT_H, POT_Y, SURFACE_Y, WATER_Y } from './dims.js';

// A glass jug you pick up and pour from. The water inside stays level when the
// jug tips, sloshes when you move it, and leaves as a falling stream that fills
// the pot.

const H = 1.12;
const MID = H / 2; // the jug turns around its middle
const SPOUT = new THREE.Vector3(-0.7, MID - 0.02, 0);
const OVER = POT_Y + POT_H + 0.78; // height of the jug's middle while pouring
const POUR_SECONDS = 4;
const GRAVITY = 7;
const SEG = 22;
const AROUND = 10;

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

// Falling water: clear in the middle, bright where it curves away, with streaks
// of light sliding down it.
function makeStream() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 } },
    side: THREE.DoubleSide,
    vertexShader: vertex,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec3 vN;
      varying vec3 vW;
      void main() {
        vec3 ray = normalize(vW - cameraPosition);
        vec3 n = normalize(vN);
        float facing = abs(dot(n, ray));
        float edge = pow(clamp(1.0 - facing, 0.0, 1.0), 1.5);
        float streak = smoothstep(0.55, 0.95, sin(vW.y * 13.0 + time * 26.0 + n.x * 3.0) * 0.5 + 0.5) * smoothstep(0.2, 0.7, facing);
        vec3 c = mix(vec3(0.34, 0.78, 0.86), vec3(0.05, 0.42, 0.55), edge);
        c = mix(c, vec3(0.95, 1.1, 1.1), max(streak * 0.55, smoothstep(0.35, 0.6, n.x * -0.6 + n.y * 0.2 + n.z * 0.55) * 0.75));
        gl_FragColor = vec4(c, 0.78 + 0.2 * edge);
      }`,
  });
}

function buildParts() {
  const level = { level: { value: new THREE.Vector3() }, up: { value: new THREE.Vector3(0, 1, 0) } };
  const bend = new THREE.CatmullRomCurve3([[0.47, 0.96], [0.72, 0.98], [0.87, 0.8], [0.84, 0.5], [0.66, 0.31], [0.44, 0.28]].map(([x, y]) => new THREE.Vector3(x, y - MID, 0)));
  const flow = new THREE.BufferGeometry();
  flow.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * AROUND * 3), 3));
  flow.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((SEG + 1) * AROUND * 3), 3));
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
  };
}

export function Jug({ game }) {
  const { camera, gl, size, pointer } = useThree();
  const group = useRef();
  const stream = useRef();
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
      width: 0,
      spatter: 0,
      ray: new THREE.Raycaster(),
      t: new THREE.Vector3(),
      pull: new THREE.Vector3(),
      tip: new THREE.Vector3(),
    }),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const home = () => (tall ? s.t.set(1.0, MID, 2.2) : s.t.set(2.3, MID, 0.85));
  const onPlane = (out) => {
    s.ray.setFromCamera(pointer, camera);
    const { origin, direction } = s.ray.ray;
    return out.copy(origin).addScaledVector(direction, (0.1 - origin.z) / direction.z);
  };

  useEffect(() => {
    game.pour = () => {
      if (s.mode === 'home') s.mode = 'auto';
    };
    const release = () => {
      if (s.mode !== 'held') return;
      s.mode = 'home';
      gl.domElement.style.cursor = '';
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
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
    if (game.fill >= 1 && s.mode !== 'home') {
      s.mode = 'home';
      gl.domElement.style.cursor = '';
    }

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
    } else {
      // on the way back, stay high until it's clear of the pot
      target.y = Math.max(target.y, OVER * (1 - THREE.MathUtils.smoothstep(s.pos.x, 1.4, 2.1)));
      if (target.y > 1) target.x = 2.3;
    }
    const held = s.mode === 'held';
    s.vel.addScaledVector(s.pull.copy(target).sub(s.pos), (held ? 150 : 34) * dt).multiplyScalar(Math.exp(-(held ? 18 : 9) * dt));
    s.pos.addScaledVector(s.vel, dt);

    // --- tipping: starts over the pot, and an emptier jug has to tip further ---
    const spill = 0.62 + 0.62 * game.fill;
    const near = s.mode === 'home' ? 0 : (1 - THREE.MathUtils.smoothstep(s.pos.x, 1.3, 1.95)) * THREE.MathUtils.smoothstep(s.pos.y, OVER - 0.5, OVER - 0.12);
    s.tilt += (near * (spill + 0.16) - s.tilt) * (1 - Math.exp(-dt * 5));
    const flow = near > 0 && game.fill < 1 ? THREE.MathUtils.clamp((s.tilt - spill) / 0.14, 0, 1) : 0;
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
    const surface = parts.level.level.value.set(0, 0.95 - 0.78 * game.fill - MID, 0).applyMatrix4(group.current.matrixWorld);
    if (s.tilt > 0.3) surface.y = Math.min(surface.y, s.tip.y + 0.02);
    parts.level.up.value.set(s.slosh.x, 1, s.slosh.y).normalize();

    // --- the stream ---
    const top = POT_Y + WATER_Y.value;
    const fall = Math.sqrt((2 * Math.max(0.05, s.tip.y - top)) / GRAVITY);
    if (flow > 0.02) {
      if (s.tail > 0) s.head = s.tail = 0;
      s.head = Math.min(fall, s.head + dt);
    } else if (s.head > 0) {
      s.head = Math.min(fall, s.head + dt);
      s.tail += dt;
      if (s.tail >= s.head) s.head = s.tail = 0;
    }
    s.width += (0.045 + 0.07 * flow - s.width) * (1 - Math.exp(-dt * 8));
    const landing = s.head > 0 && s.head >= fall - 0.001;
    const speed = 0.5 + 0.35 * flow;
    stream.current.visible = s.head > 0.005;
    parts.water.uniforms.time.value = t;
    if (stream.current.visible) {
      const pos = parts.flow.attributes.position;
      const nor = parts.flow.attributes.normal;
      for (let i = 0; i <= SEG; i++) {
        const time = THREE.MathUtils.lerp(s.tail, s.head, i / SEG);
        const x = s.tip.x - speed * time;
        const y = s.tip.y - 0.5 * GRAVITY * time * time;
        const vy = -GRAVITY * time;
        const len = Math.hypot(speed, vy);
        const nx = -vy / len; // across the stream, in the plane it falls in
        const ny = -speed / len;
        const end = i === SEG && !landing ? 0.1 : 1;
        const r = (s.width / Math.sqrt(1 + time * 2.4)) * end * (1 + 0.16 * Math.sin(time * 42 - t * 30) * Math.min(1, time * 5));
        const flat = 1 + 0.9 * Math.exp(-time * 9); // a ribbon at the lip that pulls itself round as it falls
        for (let j = 0; j < AROUND; j++) {
          const a = (j / AROUND) * Math.PI * 2;
          const c = Math.cos(a);
          const q = Math.sin(a);
          pos.setXYZ(i * AROUND + j, x + (nx * c * r) / flat, y + (ny * c * r) / flat, s.tip.z + q * r * flat);
          nor.setXYZ(i * AROUND + j, nx * c, ny * c, q);
        }
      }
      pos.needsUpdate = true;
      nor.needsUpdate = true;
    }
    if (landing) {
      const x = s.tip.x - speed * fall;
      if (game.fill < 1) game.fill = Math.min(1, game.fill + (dt / POUR_SECONDS) * Math.max(0.25, flow));
      WATER_Y.value = THREE.MathUtils.lerp(FLOOR_Y + 0.006, SURFACE_Y, game.fill);
      s.spatter += dt * 30;
      while (s.spatter > 1) {
        s.spatter -= 1;
        game.spatter(x + (Math.random() - 0.5) * 0.12, s.tip.z + (Math.random() - 0.5) * 0.12);
      }
    }
    game.pouring = landing ? Math.max(0.35, flow) : 0;
  });

  const grab = (e) => {
    if (game.step !== 'pour' || game.moving || s.mode !== 'home' || game.fill >= 1) return;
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
      <mesh ref={stream} geometry={parts.flow} material={parts.water} frustumCulled={false} renderOrder={27} visible={false} />
    </>
  );
}

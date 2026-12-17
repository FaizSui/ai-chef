import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls, RoundedBox } from '@react-three/drei';
import { EffectComposer, Bloom, DepthOfField, HueSaturation, N8AO, SMAA, Vignette } from '@react-three/postprocessing';
import { createWaterSim, createCaustics, makeWaterMaterial, makeFloorMaterial } from './water.js';

// Quality spike: a pot of boiling water with eggs, on a gas burner.
// Art direction: stylized realistic, like a Pixar film or a Fortnite trailer.
// Real lighting and materials, chunky exaggerated shapes, saturated warm/cool
// color, juicy motion. Rendering: height-field water, refraction, caustics.

const R_IN = 1; // inner radius of the pot
const BOUNDS = R_IN * 2;
const FLOOR_Y = 0.1;
const SURFACE_Y = 0.8;
const POT_H = 0.95;
const POT_Y = 0.34; // where the pot sits, on the burner grate
const KEY_DIR = new THREE.Vector3(-3, 5, 2); // where the warm key light comes from
const HDR = `${import.meta.env.BASE_URL}hdr/lebombo_1k.hdr`; // Poly Haven, CC0

// Soft, chunky speckles in the cream enamel. A pattern under the water is what
// makes the water's bending of light visible.
const SPECKLE = /* glsl */ `
  float speckHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float speckle(vec2 p) {
    vec2 g = floor(p);
    float best = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = g + vec2(x, y);
      vec2 o = vec2(speckHash(c), speckHash(c + 7.1));
      float r = 0.1 + 0.2 * speckHash(c + 3.3);
      float on = step(0.6, speckHash(c + 11.7));
      best = max(best, on * (1.0 - smoothstep(r * 0.6, r, length(p - c - o))));
    }
    return best;
  }
`;
const ENAMEL = 'vec3(0.97, 0.93, 0.85)';
const POT_RED = '#c8281e';
// the same red in the linear color space shaders work in, so the body matches the rim and handles
const RED_LINEAR = new THREE.Color(POT_RED).toArray().map((v) => v.toFixed(4)).join(', ');

export default function PotSpike() {
  const [heat, setHeat] = useState(0.75);
  const heatRef = useRef(heat);
  heatRef.current = heat;

  return (
    <div className="spike">
      <Canvas
        shadows="soft"
        dpr={[1, 2]}
        camera={{ position: [0, 3.5, 4.7], fov: 34 }}
        gl={{ antialias: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.0 }}
      >
        <Scene heatRef={heatRef} />
        <OrbitControls
          target={[0, 0.9, 0]}
          enablePan={false}
          enableZoom={false}
          minPolarAngle={0.5}
          maxPolarAngle={1.05}
          rotateSpeed={0.5}
          autoRotate
          autoRotateSpeed={0.35}
        />
        <EffectComposer multisampling={0}>
          <N8AO aoRadius={0.4} intensity={2.4} distanceFalloff={0.6} />
          <DepthOfField target={[0, 1.2, 0]} worldFocusRange={4.5} bokehScale={4} />
          <Bloom mipmapBlur luminanceThreshold={0.82} intensity={0.75} radius={0.65} />
          <HueSaturation saturation={0.12} />
          <SMAA />
          <Vignette offset={0.3} darkness={0.6} />
        </EffectComposer>
      </Canvas>

      <div className="spike-ui">
        <label htmlFor="heat">Heat</label>
        <input id="heat" type="range" min="0" max="1" step="0.01" value={heat} onChange={(e) => setHeat(+e.target.value)} />
      </div>
    </div>
  );
}

function Scene({ heatRef }) {
  return (
    <>
      <Environment files={HDR} background backgroundBlurriness={0.22} backgroundIntensity={0.85} environmentIntensity={0.5} />
      {/* warm key, cool rim, soft sky/ground fill: the classic animated-film setup */}
      <directionalLight
        position={KEY_DIR.toArray()}
        color="#ffcf9e"
        intensity={2.6}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
        shadow-camera-left={-3.5}
        shadow-camera-right={3.5}
        shadow-camera-top={3.5}
        shadow-camera-bottom={-3.5}
      />
      <directionalLight position={[3.5, 3, -4]} color="#8fb9ff" intensity={1.8} />
      <hemisphereLight args={['#a9cbff', '#6e4a2c', 0.35]} />

      <Counter />
      <Burner heatRef={heatRef} />
      <group position={[0, POT_Y, 0]}>
        <Pot />
        <Boil heatRef={heatRef} />
        <SteamPuffs heatRef={heatRef} />
      </group>
    </>
  );
}

// --- a chunky butcher-block counter ---
function Counter() {
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55 });
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float board = floor(vW.z * 1.6);
           float grain = sin(vW.x * 7.0 + sin(vW.z * 3.1 + board * 2.3) * 1.8 + board * 5.0) * 0.5 + 0.5;
           vec3 light = vec3(0.86, 0.6, 0.36);
           vec3 dark = vec3(0.66, 0.4, 0.21);
           diffuseColor.rgb = mix(dark, light, grain * 0.7 + 0.3 * fract(board * 0.37));`
        );
    };
    return m;
  }, []);
  return (
    <>
      <RoundedBox args={[10, 0.6, 6]} radius={0.12} smoothness={4} position={[0, -0.3, 0]} material={material} receiveShadow />
      <ContactShadows position={[0, 0.003, 0]} opacity={0.55} scale={7} blur={2.2} far={1.2} />
    </>
  );
}

// --- cast-iron gas burner with a ring of stylized blue flames ---
function Burner({ heatRef }) {
  const flameMat = useMemo(() => makeFlameMaterial(), []);
  const glowMat = useMemo(() => makeGlowMaterial(flameMat), [flameMat]);
  const count = 26;
  useFrame(({ clock }) => {
    flameMat.uniforms.time.value = clock.elapsedTime;
    flameMat.uniforms.heat.value = THREE.MathUtils.lerp(flameMat.uniforms.heat.value, heatRef.current, 0.08);
  });
  const iron = <meshStandardMaterial color="#1b1c1f" roughness={0.6} metalness={0.35} envMapIntensity={0.5} />;
  return (
    <group>
      <mesh position={[0, 0.07, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.18, 1.26, 0.14, 64]} />
        {iron}
      </mesh>
      <mesh position={[0, 0.17, 0]} castShadow>
        <cylinderGeometry args={[0.8, 0.84, 0.07, 64]} />
        {iron}
      </mesh>
      <mesh position={[0, 0.146, 0]} rotation-x={-Math.PI / 2} material={glowMat}>
        <planeGeometry args={[3, 3]} />
      </mesh>
      {Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.82, 0.34, Math.sin(a) * 0.82]} rotation-z={Math.cos(a) * -0.35} rotation-x={Math.sin(a) * 0.35} material={flameMat}>
            <coneGeometry args={[0.065, 0.34, 14, 1, true]} />
          </mesh>
        );
      })}
      {/* grate arms the pot rests on, with rounded ends */}
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.95, 0.3, Math.sin(a) * 0.95]} rotation={[0, -a, Math.PI / 2]} castShadow>
            <capsuleGeometry args={[0.055, 0.5, 6, 12]} />
            {iron}
          </mesh>
        );
      })}
    </group>
  );
}

function makeFlameMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, heat: { value: 0.75 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float time;
      uniform float heat;
      varying float vY;
      void main() {
        vY = uv.y;
        vec3 p = position;
        float k = smoothstep(-0.17, 0.17, p.y);
        p.y = (p.y + 0.17) * (0.15 + heat * 1.15) - 0.17;
        p.xz *= 1.0 - 0.25 * k;
        float seed = modelMatrix[3].x * 9.0 + modelMatrix[3].z * 7.0;
        p.x += sin(time * 14.0 + seed) * 0.02 * k;
        p.z += cos(time * 12.0 + seed) * 0.02 * k;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float heat;
      varying float vY;
      void main() {
        vec3 core = vec3(0.6, 1.4, 3.2);
        vec3 tip = vec3(0.15, 0.3, 1.6);
        float a = pow(1.0 - vY, 1.3) * smoothstep(0.0, 0.06, vY);
        gl_FragColor = vec4(mix(core, tip, vY) * a * heat, a * heat);
      }
    `,
  });
}

// A soft blue pool of light on the burner, painted on (a real light would shine into the pot).
function makeGlowMaterial(flameMat) {
  return new THREE.ShaderMaterial({
    uniforms: { heat: flameMat.uniforms.heat, time: flameMat.uniforms.time },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float heat; uniform float time; varying vec2 vUv;
      void main(){
        float r = length(vUv - 0.5) * 2.0;
        float ring = exp(-pow((r - 0.55) / 0.2, 2.0));
        float flicker = 0.9 + 0.1 * sin(time * 17.0);
        gl_FragColor = vec4(vec3(0.3, 0.5, 1.0) * ring * heat * 0.3 * flicker, 1.0);
      }`,
  });
}

// --- the pot: glossy red enamel, cream speckled inside, thick rolled rim, loop handles ---
function Pot() {
  const shell = useMemo(() => {
    const outer = R_IN + 0.09;
    const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(outer - 0.12, 0), new THREE.Vector2(outer - 0.02, 0.05)];
    // a slightly bellied outside, like a cartoon pot
    for (let k = 0; k <= 12; k++) {
      const v = k / 12;
      pts.push(new THREE.Vector2(outer + 0.07 * Math.sin(v * Math.PI), 0.12 + v * (POT_H - 0.2)));
    }
    // over the top (hidden under the rolled rim) and down the inside
    pts.push(new THREE.Vector2(R_IN, POT_H - 0.04), new THREE.Vector2(R_IN, FLOOR_Y + 0.08), new THREE.Vector2(R_IN - 0.08, FLOOR_Y), new THREE.Vector2(0, FLOOR_Y));
    return new THREE.LatheGeometry(pts, 128);
  }, []);
  const red = <meshPhysicalMaterial color={POT_RED} roughness={0.3} clearcoat={1} clearcoatRoughness={0.1} />;
  return (
    <group>
      <mesh geometry={shell} castShadow receiveShadow>
        <PotMaterial />
      </mesh>
      {/* rolled rim */}
      <mesh position={[0, POT_H - 0.03, 0]} rotation-x={Math.PI / 2} castShadow>
        <torusGeometry args={[R_IN + 0.06, 0.075, 20, 128]} />
        {red}
      </mesh>
      {/* loop handles */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[s * (R_IN + 0.12), POT_H - 0.2, 0]} rotation-z={-s * Math.PI / 2} castShadow>
          <torusGeometry args={[0.2, 0.065, 16, 32, Math.PI]} />
          {red}
        </mesh>
      ))}
    </group>
  );
}

// Red enamel outside, cream speckled enamel inside, chosen by distance from the axis.
function PotMaterial() {
  const material = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 });
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;\n' + SPECKLE)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float rr = length(vLocal.xz);
           bool outside = rr > ${(R_IN + 0.02).toFixed(3)} || vLocal.y < 0.04;
           vec2 sp = vec2(atan(vLocal.z, vLocal.x) * 22.0, vLocal.y * 22.0);
           vec3 inner = ${ENAMEL} * (1.0 - 0.5 * speckle(sp));
           diffuseColor.rgb = outside ? vec3(${RED_LINEAR}) : inner;`
        );
    };
    return m;
  }, []);
  return <primitive object={material} attach="material" />;
}

// --- boiling: water surface, caustics, bubbles, bloops, foam, splashes, eggs ---
const MAX_BUBBLES = 300;
const MAX_BLOOPS = 60;
const MAX_DROPLETS = 80;
const FOAM = 90;

function Boil({ heatRef }) {
  const { gl } = useThree();
  const sim = useMemo(() => createWaterSim(gl), [gl]);
  const caustics = useMemo(() => createCaustics(gl, { bounds: BOUNDS, surfaceY: SURFACE_Y, floorY: FLOOR_Y, light: KEY_DIR.clone().negate().normalize() }), [gl]);
  const waterMat = useMemo(() => {
    const m = makeWaterMaterial(BOUNDS);
    m.color.set('#c4f1ea'); // a little turquoise, so the water reads as water
    return m;
  }, []);
  const floorMat = useMemo(
    () => makeFloorMaterial(caustics.texture, BOUNDS, { color: '#ffffff', roughness: 0.35 }, SPECKLE, ENAMEL, 22),
    [caustics]
  );
  useEffect(() => () => (sim.dispose(), caustics.dispose()), [sim, caustics]);

  const bubbles = useRef();
  const bloops = useRef();
  const droplets = useRef();
  const foam = useRef();
  const eggs = useRef([]);
  const state = useMemo(
    () => ({
      bubbles: Array.from({ length: MAX_BUBBLES }, () => ({ alive: false })),
      bloops: Array.from({ length: MAX_BLOOPS }, () => ({ alive: false })),
      droplets: Array.from({ length: MAX_DROPLETS }, () => ({ alive: false })),
      heat: heatRef.current,
    }),
    [heatRef]
  );
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const toUv = (x, z) => [x / BOUNDS + 0.5, -z / BOUNDS + 0.5];

  const poke = (e) => {
    const local = e.point.clone();
    e.object.parent.worldToLocal(local);
    const [u, v] = toUv(local.x, local.z);
    sim.drop(u, v, 0.03, -0.025);
  };

  const take = (list) => list.find((o) => !o.alive);

  useFrame(({ clock }, dt) => {
    dt = Math.min(dt, 1 / 30);
    state.heat = THREE.MathUtils.lerp(state.heat, heatRef.current, 0.04);
    const heat = state.heat;
    const t = clock.elapsedTime;

    // bubbles form on the hot floor; more and bigger as the heat goes up
    const rate = heat * heat * 160;
    let spawn = Math.floor(rate * dt) + (Math.random() < (rate * dt) % 1 ? 1 : 0);
    while (spawn-- > 0) {
      const b = take(state.bubbles);
      if (!b) break;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 0.86;
      Object.assign(b, { alive: true, x: Math.cos(a) * r, z: Math.sin(a) * r, y: FLOOR_Y, size: 0, max: 0.015 + Math.random() * 0.045 * (0.4 + heat), age: 0, v: 0, seed: Math.random() * 10 });
    }
    let n = 0;
    for (const b of state.bubbles) {
      if (!b.alive) continue;
      b.age += dt;
      if (b.age < 0.22) {
        b.size = b.max * (b.age / 0.22);
        b.y = FLOOR_Y + b.size;
      } else {
        b.v = Math.min(1.0, b.v + dt * 3.5);
        b.y += b.v * dt;
        b.x += Math.sin(t * 9 + b.seed) * 0.0018;
      }
      if (b.y > SURFACE_Y - b.size * 0.4) {
        const [u, v] = toUv(b.x, b.z);
        sim.drop(u, v, 0.01 + b.size * 0.45, b.size * 0.25);
        // a little dome pops up where a big bubble breaks the surface
        if (b.size > 0.025) {
          const d = take(state.bloops);
          if (d) Object.assign(d, { alive: true, x: b.x, z: b.z, age: 0, size: b.size * 2.4 });
        }
        // at a hard boil, droplets jump out
        if (heat > 0.65 && Math.random() < (heat - 0.65) * 1.6) {
          const k = 1 + Math.floor(Math.random() * 2);
          for (let j = 0; j < k; j++) {
            const p = take(state.droplets);
            if (!p) break;
            const a = Math.random() * Math.PI * 2;
            Object.assign(p, { alive: true, x: b.x, y: SURFACE_Y, z: b.z, vx: Math.cos(a) * 0.35, vz: Math.sin(a) * 0.35, vy: 0.9 + Math.random() * 1.1 * heat, size: 0.012 + Math.random() * 0.018 });
          }
        }
        b.alive = false;
        continue;
      }
      tmp.position.set(b.x, b.y, b.z);
      tmp.scale.setScalar(b.size);
      tmp.rotation.set(0, 0, 0);
      tmp.updateMatrix();
      bubbles.current.setMatrixAt(n++, tmp.matrix);
    }
    bubbles.current.count = n;
    bubbles.current.instanceMatrix.needsUpdate = true;

    n = 0;
    for (const d of state.bloops) {
      if (!d.alive) continue;
      d.age += dt;
      const k = d.age / 0.16;
      if (k >= 1) {
        d.alive = false;
        continue;
      }
      tmp.position.set(d.x, SURFACE_Y, d.z);
      tmp.scale.set(d.size * k, d.size * Math.sin(k * Math.PI) * 0.8, d.size * k);
      tmp.updateMatrix();
      bloops.current.setMatrixAt(n++, tmp.matrix);
    }
    bloops.current.count = n;
    bloops.current.instanceMatrix.needsUpdate = true;

    n = 0;
    for (const p of state.droplets) {
      if (!p.alive) continue;
      p.vy -= 6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const r = Math.hypot(p.x, p.z);
      if (r > 0.94) {
        p.x *= 0.94 / r;
        p.z *= 0.94 / r;
        p.vx *= -0.4;
        p.vz *= -0.4;
      }
      if (p.y < SURFACE_Y && p.vy < 0) {
        const [u, v] = toUv(p.x, p.z);
        sim.drop(u, v, 0.02, -p.size * 0.5);
        p.alive = false;
        continue;
      }
      tmp.position.set(p.x, p.y, p.z);
      const stretch = 1 + Math.min(1.2, Math.abs(p.vy) * 0.35);
      tmp.scale.set(p.size, p.size * stretch, p.size);
      tmp.updateMatrix();
      droplets.current.setMatrixAt(n++, tmp.matrix);
    }
    droplets.current.count = n;
    droplets.current.instanceMatrix.needsUpdate = true;

    // foam gathers around the edge at a rolling boil
    const foamAmount = THREE.MathUtils.smoothstep(heat, 0.5, 0.95);
    for (let i = 0; i < FOAM; i++) {
      const a = (i / FOAM) * Math.PI * 2 + Math.sin(i * 12.9) * 0.03;
      const r = 0.94 - (Math.sin(i * 7.7) * 0.5 + 0.5) * 0.06;
      const s = foamAmount * (0.025 + 0.03 * (Math.sin(i * 3.3 + t * 3) * 0.5 + 0.5));
      tmp.position.set(Math.cos(a) * r, SURFACE_Y + Math.sin(t * 6 + i) * 0.006, Math.sin(a) * r);
      tmp.scale.set(s, s * 0.6, s);
      tmp.updateMatrix();
      foam.current.setMatrixAt(i, tmp.matrix);
    }
    foam.current.instanceMatrix.needsUpdate = true;
    foam.current.visible = foamAmount > 0.01;

    // a rolling boil keeps the whole surface moving
    if (Math.random() < heat * heat * 0.6) {
      sim.drop(Math.random(), Math.random(), 0.05, (Math.random() - 0.5) * 0.016 * heat);
    }

    sim.step();
    waterMat.userData.heightmap.value = sim.texture;
    caustics.render(sim.texture);

    // eggs rock when bubbles knock them
    eggs.current.forEach((egg, k) => {
      if (!egg) return;
      const j = heat * heat;
      egg.rotation.z = Math.PI / 2 + Math.sin(t * (5 + k) + k) * 0.06 * j;
      egg.rotation.x = Math.cos(t * (4.3 + k) + k * 2) * 0.05 * j;
      egg.position.y = FLOOR_Y + 0.22 + Math.abs(Math.sin(t * 7 + k)) * 0.012 * j;
    });
  });

  const eggGeo = useMemo(() => {
    const pts = [];
    for (let k = 0; k <= 40; k++) {
      const v = k / 40;
      const y = -Math.cos(v * Math.PI);
      const r = Math.sin(v * Math.PI) * (1 - 0.14 * y) * 0.76;
      pts.push(new THREE.Vector2(r, y));
    }
    const g = new THREE.LatheGeometry(pts, 64);
    g.scale(0.3, 0.3, 0.3);
    return g;
  }, []);

  return (
    <group>
      <mesh position={[0, FLOOR_Y + 0.0005, 0]} rotation-x={-Math.PI / 2} material={floorMat} receiveShadow>
        <circleGeometry args={[R_IN - 0.06, 96]} />
      </mesh>

      {[
        [-0.34, 0.14, 0.5],
        [0.36, -0.16, -0.7],
      ].map(([x, z, ry], k) => (
        <mesh key={k} ref={(m) => (eggs.current[k] = m)} geometry={eggGeo} position={[x, FLOOR_Y + 0.22, z]} rotation={[0, ry, Math.PI / 2]} castShadow receiveShadow>
          <meshPhysicalMaterial color="#fff0dc" roughness={0.42} sheen={0.5} sheenColor="#fff6ea" clearcoat={0.15} />
        </mesh>
      ))}

      <instancedMesh ref={bubbles} args={[null, null, MAX_BUBBLES]} frustumCulled={false}>
        <sphereGeometry args={[1, 16, 12]} />
        <BubbleMaterial />
      </instancedMesh>

      <mesh position={[0, SURFACE_Y, 0]} rotation-x={-Math.PI / 2} material={waterMat} onPointerMove={poke}>
        <planeGeometry args={[BOUNDS, BOUNDS, 127, 127]} />
      </mesh>

      <instancedMesh ref={bloops} args={[null, null, MAX_BLOOPS]} frustumCulled={false}>
        <sphereGeometry args={[1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial color="#e9fbf8" roughness={0.05} clearcoat={1} transparent opacity={0.55} />
      </instancedMesh>

      <instancedMesh ref={droplets} args={[null, null, MAX_DROPLETS]} frustumCulled={false} castShadow>
        <sphereGeometry args={[1, 14, 10]} />
        <meshPhysicalMaterial color="#e2fbff" roughness={0.02} clearcoat={1} envMapIntensity={2} />
      </instancedMesh>

      <instancedMesh ref={foam} args={[null, null, FOAM]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 8]} />
        <meshStandardMaterial color="#ffffff" roughness={0.35} />
      </instancedMesh>
    </group>
  );
}

// Air bubbles under water: pale center, bright rim and a sharp highlight.
function BubbleMaterial() {
  const m = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: /* glsl */ `
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
            vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
            vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vec3 n = normalize(vN);
            float f = pow(1.0 - abs(dot(n, vV)), 2.0);
            float spec = pow(max(dot(reflect(-vV, n), normalize(vec3(-0.4, 0.9, 0.3))), 0.0), 30.0);
            vec3 c = mix(vec3(0.82, 0.93, 0.92), vec3(1.3), f) + spec * 2.0;
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }),
    []
  );
  return <primitive object={m} attach="material" />;
}

// --- steam: puffy, lit clouds that billow up and fade, like animated-film steam ---
const MAX_PUFFS = 70;

function SteamPuffs({ heatRef }) {
  const mesh = useRef();
  const alpha = useMemo(() => new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS), 1), []);
  const puffs = useMemo(() => Array.from({ length: MAX_PUFFS }, () => ({ alive: false })), []);
  const level = useRef(heatRef.current);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const material = useMemo(() => makePuffMaterial(), []);
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.setAttribute('aAlpha', alpha);
    return g;
  }, [alpha]);

  useFrame(({ clock }, dt) => {
    dt = Math.min(dt, 1 / 30);
    level.current = THREE.MathUtils.lerp(level.current, heatRef.current, 0.03);
    const amount = THREE.MathUtils.smoothstep(level.current, 0.2, 0.9);
    const rate = amount * 22;
    let spawn = Math.floor(rate * dt) + (Math.random() < (rate * dt) % 1 ? 1 : 0);
    while (spawn-- > 0) {
      const p = puffs.find((o) => !o.alive);
      if (!p) break;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 0.7;
      Object.assign(p, { alive: true, x: Math.cos(a) * r, y: SURFACE_Y + 0.05, z: Math.sin(a) * r, age: 0, life: 2.6 + Math.random() * 1.6, size: 0.22 + Math.random() * 0.18, seed: Math.random() * 10 });
    }
    const t = clock.elapsedTime;
    let n = 0;
    for (const p of puffs) {
      if (!p.alive) continue;
      p.age += dt;
      const k = p.age / p.life;
      if (k >= 1) {
        p.alive = false;
        continue;
      }
      p.y += dt * (0.45 + 0.25 * k);
      p.x += Math.sin(t * 0.8 + p.seed) * dt * 0.12 + dt * 0.05;
      p.z += Math.cos(t * 0.7 + p.seed) * dt * 0.08;
      tmp.position.set(p.x, p.y, p.z);
      tmp.scale.setScalar(p.size * (0.5 + k * 1.8));
      tmp.updateMatrix();
      mesh.current.setMatrixAt(n, tmp.matrix);
      alpha.array[n] = Math.sin(Math.min(1, k * 4) * Math.PI * 0.5) * (1 - k) * 0.75 * (0.4 + amount * 0.6);
      n++;
    }
    mesh.current.count = n;
    mesh.current.instanceMatrix.needsUpdate = true;
    alpha.needsUpdate = true;
    material.uniforms.time.value = t;
  });

  return (
    <instancedMesh ref={mesh} args={[geometry, material, MAX_PUFFS]} frustumCulled={false} renderOrder={20} />
  );
}

function makePuffMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, keyDir: { value: KEY_DIR.clone().normalize() } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aAlpha;
      varying vec2 vUv;
      varying float vAlpha;
      varying float vSeed;
      varying vec3 vRight;
      varying vec3 vUp;
      void main() {
        vUv = uv;
        vAlpha = aAlpha;
        vSeed = float(gl_InstanceID) * 1.73;
        vec3 center = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float scale = length(instanceMatrix[0].xyz);
        vRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 world = center + (vRight * position.x + vUp * position.y) * scale;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 keyDir;
      uniform float time;
      varying vec2 vUv;
      varying float vAlpha;
      varying float vSeed;
      float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * vnoise(p); p *= 2.1; a *= 0.5; } return v; }
      varying vec3 vRight;
      varying vec3 vUp;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r2 = dot(p, p);
        if (r2 > 1.0) discard;
        // shade it like a soft ball lit by the warm key light
        vec3 n = normalize(vRight * p.x + vUp * p.y + cross(vRight, vUp) * sqrt(1.0 - r2));
        float lit = dot(n, keyDir) * 0.5 + 0.5;
        vec3 col = mix(vec3(0.62, 0.7, 0.82), vec3(1.0, 0.96, 0.9), lit);
        // break the round edge up into billowy cloud
        float cloud = fbm(p * 1.8 + vec2(vSeed, vSeed * 0.7) + vec2(0.0, -time * 0.25));
        float a = vAlpha * smoothstep(1.0, 0.1, r2) * smoothstep(0.3, 0.7, cloud + (1.0 - r2) * 0.35);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

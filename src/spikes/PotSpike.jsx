import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { EffectComposer, Bloom, N8AO, SMAA, Vignette } from '@react-three/postprocessing';
import { createWaterSim, createCaustics, makeWaterMaterial, makeFloorMaterial } from './water.js';

// Quality spike: a pot of boiling water with eggs, on a gas flame.
// Look: Ramen Pot (soft, rounded, one object on a little table).
// Rendering: WebGL Water (height-field water, refraction, caustics).

const R_IN = 1; // inner radius of the pot
const BOUNDS = R_IN * 2;
const FLOOR_Y = 0.1;
const SURFACE_Y = 0.78;
const POT_H = 0.92;
const BG = '#24323f';
const ENAMEL = 'vec3(0.86, 0.84, 0.8)';

// Speckled enamel, like a real enamel pot. The pattern is what makes the
// water's bending of light visible (a plain white floor hides it).
const SPECKLE = /* glsl */ `
  float speckHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float speckle(vec2 p) {
    vec2 g = floor(p);
    float best = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = g + vec2(x, y);
      vec2 o = vec2(speckHash(c), speckHash(c + 7.1));
      float r = 0.08 + 0.22 * speckHash(c + 3.3);
      float on = step(0.55, speckHash(c + 11.7));
      best = max(best, on * (1.0 - smoothstep(r * 0.7, r, length(p - c - o))));
    }
    return best;
  }
`;


export default function PotSpike() {
  const [heat, setHeat] = useState(0.7);
  const heatRef = useRef(heat);
  heatRef.current = heat;

  return (
    <div className="spike">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 4.3, 5.9], fov: 30 }}
        gl={{ antialias: false, toneMapping: THREE.AgXToneMapping, toneMappingExposure: 0.95 }}
      >
        <color attach="background" args={[BG]} />
        <fog attach="fog" args={[BG, 9, 16]} />
        <Scene heatRef={heatRef} />
        <OrbitControls
          target={[0, 0.75, 0]}
          enablePan={false}
          enableZoom={false}
          minPolarAngle={0.35}
          maxPolarAngle={1.15}
          rotateSpeed={0.5}
        />
        <EffectComposer multisampling={0}>
          <N8AO aoRadius={0.35} intensity={2.2} distanceFalloff={0.6} />
          <Bloom mipmapBlur luminanceThreshold={0.95} intensity={0.9} radius={0.6} />
          <SMAA />
          <Vignette offset={0.25} darkness={0.55} />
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
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={1.4} position={[0, 5, 1]} scale={[5, 5, 1]} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={1.2} color="#ffd9b0" position={[-5, 2, 2]} scale={[3, 4, 1]} rotation-y={Math.PI / 2} />
        <Lightformer form="rect" intensity={0.8} color="#b8d4ff" position={[5, 1.5, -2]} scale={[3, 4, 1]} rotation-y={-Math.PI / 2} />
        {/* a big soft "window" behind the pot: the water mirrors it, which is what makes water read as water */}
        <Lightformer form="rect" intensity={1.1} color="#eaf2ff" position={[0, 4.5, -6]} scale={[7, 1.6, 1]} />
      </Environment>
      <directionalLight
        position={[-1.8, 6, 1.4]}
        intensity={1.25}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-camera-left={-3}
        shadow-camera-right={3}
        shadow-camera-top={3}
        shadow-camera-bottom={-3}
      />
      <ambientLight intensity={0.15} />

      <Table />
      <Stove heatRef={heatRef} />
      <group position={[0, 0.42, 0]}>
        <Pot />
        <Boil heatRef={heatRef} />
        <Steam heatRef={heatRef} />
      </group>
    </>
  );
}

function Table() {
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[4.2, 96]} />
        <meshStandardMaterial color="#e6ddd0" roughness={0.9} />
      </mesh>
      <ContactShadows position={[0, 0.002, 0]} opacity={0.5} scale={6} blur={2.4} far={1.5} />
    </>
  );
}

// --- the stove: a dark block with a ring of gas flames ---
function Stove({ heatRef }) {
  const flames = useRef();
  const flameMat = useMemo(() => makeFlameMaterial(), []);
  const count = 28;
  useFrame(({ clock }) => {
    flameMat.uniforms.time.value = clock.elapsedTime;
    flameMat.uniforms.heat.value = THREE.MathUtils.lerp(flameMat.uniforms.heat.value, heatRef.current, 0.08);
  });
  // A soft blue pool of light on the stove top, painted on (a real light here would shine into the pot).
  const glowMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { heat: flameMat.uniforms.heat, time: flameMat.uniforms.time },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float heat; uniform float time; varying vec2 vUv;
          void main(){
            float r = length(vUv - 0.5) * 2.0;
            float ring = exp(-pow((r - 0.62) / 0.22, 2.0));
            float flicker = 0.92 + 0.08 * sin(time * 17.0);
            gl_FragColor = vec4(vec3(0.25, 0.42, 1.0) * ring * heat * 0.55 * flicker, 1.0);
          }`,
      }),
    [flameMat]
  );
  return (
    <group>
      <mesh position={[0, 0.335, 0]} rotation-x={-Math.PI / 2} material={glowMat}>
        <planeGeometry args={[2.8, 2.8]} />
      </mesh>
      <RoundedBlock />
      <group ref={flames} position={[0, 0.3, 0]}>
        {Array.from({ length: count }, (_, i) => {
          const a = (i / count) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(a) * 0.86, 0.08, Math.sin(a) * 0.86]} material={flameMat}>
              <coneGeometry args={[0.05, 0.3, 12, 1, true]} />
            </mesh>
          );
        })}
      </group>
      {/* burner crown */}
      <mesh position={[0, 0.3, 0]} castShadow>
        <cylinderGeometry args={[0.86, 0.9, 0.05, 64]} />
        <meshStandardMaterial color="#2b2f36" roughness={0.45} metalness={0.6} />
      </mesh>
      {/* grate arms the pot sits on */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[0, 0.39, 0]} rotation-y={(i * Math.PI) / 4} castShadow>
          <boxGeometry args={[2.1, 0.06, 0.07]} />
          <meshStandardMaterial color="#1c1f24" roughness={0.6} metalness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

function RoundedBlock() {
  const geometry = useMemo(() => {
    const s = new THREE.Shape();
    const w = 1.25;
    const r = 0.35;
    s.moveTo(-w + r, -w);
    s.lineTo(w - r, -w);
    s.quadraticCurveTo(w, -w, w, -w + r);
    s.lineTo(w, w - r);
    s.quadraticCurveTo(w, w, w - r, w);
    s.lineTo(-w + r, w);
    s.quadraticCurveTo(-w, w, -w, w - r);
    s.lineTo(-w, -w + r);
    s.quadraticCurveTo(-w, -w, -w + r, -w);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 6, curveSegments: 16 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.06, 0);
    return g;
  }, []);
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial color="#3a3f47" roughness={0.35} metalness={0.2} />
    </mesh>
  );
}

function makeFlameMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, heat: { value: 0.7 } },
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
        float k = smoothstep(-0.15, 0.15, p.y);
        p.y = (p.y + 0.15) * (0.2 + heat * 1.1) - 0.15;
        p.x += sin(time * 13.0 + modelMatrix[3].x * 9.0) * 0.012 * k;
        p.z += cos(time * 11.0 + modelMatrix[3].z * 7.0) * 0.012 * k;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float heat;
      varying float vY;
      void main() {
        vec3 core = vec3(0.55, 0.8, 2.6);
        vec3 tip = vec3(0.25, 0.35, 1.4);
        float a = (1.0 - vY) * smoothstep(0.0, 0.08, vY);
        gl_FragColor = vec4(mix(core, tip, vY) * a * heat, a * heat);
      }
    `,
  });
}

// --- the pot: enamel outside, white enamel inside, two handles ---
function Pot() {
  const shell = useMemo(() => {
    const t = 0.07;
    const pts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(R_IN + t - 0.12, 0),
      new THREE.Vector2(R_IN + t, 0.12),
      new THREE.Vector2(R_IN + t, POT_H - 0.03),
      new THREE.Vector2(R_IN + t - 0.035, POT_H),
      new THREE.Vector2(R_IN + 0.005, POT_H - 0.03),
      new THREE.Vector2(R_IN, POT_H - 0.08),
      new THREE.Vector2(R_IN, FLOOR_Y + 0.08),
      new THREE.Vector2(R_IN - 0.08, FLOOR_Y),
      new THREE.Vector2(0, FLOOR_Y),
    ];
    return new THREE.LatheGeometry(pts, 128);
  }, []);
  return (
    <group>
      <mesh geometry={shell} castShadow receiveShadow>
        <PotMaterial />
      </mesh>
      {[1, -1].map((s) => (
        <mesh key={s} position={[s * (R_IN + 0.17), POT_H - 0.16, 0]} rotation-z={s * 0.25} castShadow>
          <capsuleGeometry args={[0.07, 0.2, 8, 16]} />
          <meshPhysicalMaterial color="#7fa88f" roughness={0.28} clearcoat={0.6} />
        </mesh>
      ))}
    </group>
  );
}

// Outer enamel color, white inside: pick by the surface's distance from the axis.
function PotMaterial() {
  const material = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.26, clearcoat: 0.7, clearcoatRoughness: 0.2 });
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
           bool outside = rr > ${(R_IN + 0.02).toFixed(3)} || vLocal.y < 0.03;
           vec2 sp = vec2(atan(vLocal.z, vLocal.x) * 40.0, vLocal.y * 40.0);
           vec3 inner = ${ENAMEL} * (1.0 - 0.75 * speckle(sp));
           diffuseColor.rgb = outside ? vec3(0.42, 0.62, 0.5) : inner;`
        );
    };
    return m;
  }, []);
  return <primitive object={material} attach="material" />;
}

// --- boiling: water surface, caustics, bubbles, eggs ---
function Boil({ heatRef }) {
  const { gl } = useThree();
  const sim = useMemo(() => createWaterSim(gl), [gl]);
  const caustics = useMemo(() => createCaustics(gl, { bounds: BOUNDS, surfaceY: SURFACE_Y, floorY: FLOOR_Y }), [gl]);
  const waterMat = useMemo(() => makeWaterMaterial(BOUNDS), []);
  const floorMat = useMemo(
    () => makeFloorMaterial(caustics.texture, BOUNDS, { color: '#ffffff', roughness: 0.4 }, SPECKLE, ENAMEL),
    [caustics]
  );
  useEffect(() => () => (sim.dispose(), caustics.dispose()), [sim, caustics]);

  const bubbles = useRef();
  const pool = useMemo(() => Array.from({ length: 260 }, () => ({ alive: false })), []);
  const eggs = useRef([]);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const smoothHeat = useRef(heatRef.current);

  // pointer ripples, like poking the water
  const poke = (e) => {
    const p = e.point;
    const local = p.clone();
    e.object.parent.worldToLocal(local);
    sim.drop(local.x / BOUNDS + 0.5, -local.z / BOUNDS + 0.5, 0.03, -0.02);
  };

  useFrame(({ clock }, dt) => {
    dt = Math.min(dt, 1 / 30);
    smoothHeat.current = THREE.MathUtils.lerp(smoothHeat.current, heatRef.current, 0.04);
    const heat = smoothHeat.current;
    const t = clock.elapsedTime;

    // spawn bubbles on the hot floor, more and bigger as the heat goes up
    const rate = heat * heat * 140;
    let spawn = rate * dt + (Math.random() < (rate * dt) % 1 ? 1 : 0);
    for (const b of pool) {
      if (spawn < 1) break;
      if (b.alive) continue;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 0.86;
      Object.assign(b, {
        alive: true,
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        y: FLOOR_Y + 0.005,
        size: 0,
        max: 0.012 + Math.random() * 0.035 * (0.4 + heat),
        age: 0,
        v: 0,
        seed: Math.random() * 10,
      });
      spawn -= 1;
    }

    let i = 0;
    for (const b of pool) {
      if (!b.alive) continue;
      b.age += dt;
      if (b.age < 0.25) {
        b.size = b.max * Math.min(1, b.age / 0.25); // grows while stuck to the floor
        b.y = FLOOR_Y + b.size;
      } else {
        b.v = Math.min(0.9, b.v + dt * 3.2); // lets go and speeds up
        b.y += b.v * dt;
        b.x += Math.sin(t * 9 + b.seed) * 0.0015;
      }
      if (b.y > SURFACE_Y - b.size * 0.5) {
        sim.drop(b.x / BOUNDS + 0.5, -b.z / BOUNDS + 0.5, 0.01 + b.size * 0.45, b.size * 0.22);
        b.alive = false;
        continue;
      }
      tmp.position.set(b.x, b.y, b.z);
      tmp.scale.setScalar(b.size);
      tmp.updateMatrix();
      bubbles.current.setMatrixAt(i++, tmp.matrix);
    }
    bubbles.current.count = i;
    bubbles.current.instanceMatrix.needsUpdate = true;

    // a hard boil keeps the surface rolling a little
    if (Math.random() < heat * heat * 0.5) {
      sim.drop(Math.random(), Math.random(), 0.05, (Math.random() - 0.5) * 0.014 * heat);
    }

    sim.step();
    waterMat.userData.heightmap.value = sim.texture;
    caustics.render(sim.texture);

    // eggs rock gently when bubbles hit them
    eggs.current.forEach((egg, k) => {
      if (!egg) return;
      const j = heat * heat;
      egg.rotation.z = Math.PI / 2 + Math.sin(t * (5 + k) + k) * 0.05 * j;
      egg.rotation.x = Math.cos(t * (4.3 + k) + k * 2) * 0.04 * j;
      egg.position.y = FLOOR_Y + 0.215 + Math.abs(Math.sin(t * 7 + k)) * 0.008 * j;
    });
  });

  const eggGeo = useMemo(() => {
    const pts = [];
    for (let k = 0; k <= 32; k++) {
      const v = k / 32;
      const y = -Math.cos(v * Math.PI);
      const r = Math.sin(v * Math.PI) * (1 - 0.12 * y) * 0.74;
      pts.push(new THREE.Vector2(r, y));
    }
    const g = new THREE.LatheGeometry(pts, 48);
    g.scale(0.29, 0.29, 0.29);
    return g;
  }, []);

  return (
    <group>
      <mesh position={[0, FLOOR_Y + 0.0005, 0]} rotation-x={-Math.PI / 2} material={floorMat} receiveShadow>
        <circleGeometry args={[R_IN - 0.06, 96]} />
      </mesh>

      {[
        [-0.32, 0.12, 0.4],
        [0.34, -0.18, -0.6],
      ].map(([x, z, ry], k) => (
        <mesh
          key={k}
          ref={(m) => (eggs.current[k] = m)}
          geometry={eggGeo}
          position={[x, FLOOR_Y + 0.215, z]}
          rotation={[0, ry, Math.PI / 2]}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial color="#f3e6d3" roughness={0.55} sheen={0.4} sheenColor="#fff4e6" />
        </mesh>
      ))}

      <instancedMesh ref={bubbles} args={[null, null, 260]} frustumCulled={false}>
        <sphereGeometry args={[1, 16, 12]} />
        <BubbleMaterial />
      </instancedMesh>

      <mesh position={[0, SURFACE_Y, 0]} rotation-x={-Math.PI / 2} material={waterMat} onPointerMove={poke}>
        <planeGeometry args={[BOUNDS, BOUNDS, 127, 127]} />
      </mesh>
    </group>
  );
}

// Air bubbles under water: dark-ish center, bright rim (light bends away at the edge).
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
            float f = pow(1.0 - abs(dot(normalize(vN), vV)), 2.2);
            vec3 inside = vec3(0.86, 0.9, 0.9);
            vec3 rim = vec3(1.25);
            float spec = pow(max(dot(reflect(-vV, normalize(vN)), normalize(vec3(-0.3, 1.0, 0.4))), 0.0), 40.0);
            gl_FragColor = vec4(mix(inside, rim, f) + spec * 1.5, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }),
    []
  );
  return <primitive object={m} attach="material" />;
}

// --- steam: soft wisps that curl up from the pot ---
function Steam({ heatRef }) {
  const group = useRef();
  const mats = useMemo(() => Array.from({ length: 5 }, (_, i) => makeSteamMaterial(i)), []);
  const level = useRef(heatRef.current);
  useFrame(({ clock, camera }) => {
    level.current = THREE.MathUtils.lerp(level.current, heatRef.current, 0.02);
    mats.forEach((m) => {
      m.uniforms.time.value = clock.elapsedTime;
      m.uniforms.amount.value = THREE.MathUtils.smoothstep(level.current, 0.15, 0.9);
    });
    // face the camera, but stay upright
    group.current.children.forEach((c) => {
      c.rotation.y = Math.atan2(camera.position.x - c.position.x, camera.position.z - c.position.z);
    });
  });
  return (
    <group ref={group}>
      {mats.map((m, i) => (
        <mesh key={i} material={m} position={[(i - 2) * 0.28, SURFACE_Y + 1.05, (i % 2) * 0.25 - 0.1]} renderOrder={10}>
          <planeGeometry args={[0.9, 2.0]} />
        </mesh>
      ))}
    </group>
  );
}

function makeSteamMaterial(seed) {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, amount: { value: 0.5 }, seed: { value: seed * 3.7 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform float amount;
      uniform float seed;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
        return v;
      }
      void main() {
        float t = time * 0.35 + seed;
        vec2 p = vUv;
        // the wisp sways more as it rises
        float sway = (fbm(vec2(p.y * 1.6 - t * 0.6, seed)) - 0.5) * 0.9 * p.y;
        float x = p.x - 0.5 - sway;
        float body = exp(-pow(x / (0.07 + 0.16 * p.y), 2.0));
        float detail = fbm(vec2(p.x * 3.0, p.y * 2.2 - t * 1.4) + seed);
        float a = body * smoothstep(0.25, 0.75, detail);
        a *= smoothstep(0.0, 0.18, p.y) * smoothstep(1.0, 0.45, p.y);
        gl_FragColor = vec4(vec3(1.0), a * 0.38 * amount);
      }
    `,
  });
}

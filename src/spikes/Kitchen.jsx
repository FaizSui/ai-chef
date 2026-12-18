import { useMemo, useRef, useLayoutEffect } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Clone, Environment, Lightformer, RoundedBox, useGLTF, useTexture } from '@react-three/drei';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SUN_TRAVEL, SUN_COLOR, SUNBEAM, WALL_Z, WINDOW } from './sun.js';

// The kitchen every recipe will share: oak counter, glazed tile wall, a window
// with low afternoon sun behind it, and props the recipes will use.
// Scale: 1 unit is about 11 cm, so the pot is about 24 cm across.

const BASE = import.meta.env.BASE_URL;
const TILE = 0.44;

export function Kitchen() {
  return (
    <>
      <Lights />
      <Counter />
      <TileWall />
      <Window />
      <Dust />
      <Props />
    </>
  );
}

// --- light ---
function Lights() {
  const sunPos = SUN_TRAVEL.clone().multiplyScalar(-11);
  return (
    <>
      {/* what shiny things reflect: a real room, plus a bright four-pane window */}
      <Environment files={`${BASE}hdr/lebombo_1k.hdr`} environmentIntensity={0.26} resolution={256}>
        {[-1, 1].map((i) =>
          [-1, 1].map((j) => (
            <Lightformer key={`${i}${j}`} form="rect" intensity={11} color="#ffe3bd" position={[-1.1 + i * 0.95, 3.1 + j * 1.0, -4]} scale={[1.65, 1.75, 1]} target={[0, 0, 0]} />
          ))
        )}
      </Environment>
      {/* the sun, low and behind the pot, coming through the window */}
      <directionalLight
        position={sunPos.toArray()}
        color={SUN_COLOR}
        intensity={9}
        castShadow
        shadow-mapSize={[3072, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-radius={5}
        shadow-camera-left={-8.5}
        shadow-camera-right={8.5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-camera-near={1}
        shadow-camera-far={22}
      />
      {/* a soft card near the camera, so the side facing us isn't black */}
      <directionalLight position={[-2.5, 4, 5]} color="#ffe2c2" intensity={0.7} />
      <directionalLight position={[5, 3, 1]} color="#7fb6ff" intensity={0.4} />
      <hemisphereLight args={['#bcd9ff', '#8a5a36', 0.22]} />
    </>
  );
}

// --- butcher-block counter: Poly Haven "Oak Wood Planks" (CC0, Dimitrios Savva) ---
function Counter() {
  const [map, normalMap, roughnessMap] = useTexture([
    `${BASE}tex/oak_wood_planks_diff_1k.jpg`,
    `${BASE}tex/oak_wood_planks_nor_gl_1k.jpg`,
    `${BASE}tex/oak_wood_planks_rough_1k.jpg`,
  ]);
  useMemo(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    for (const t of [map, normalMap, roughnessMap]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(4, 4);
      t.anisotropy = 8;
    }
  }, [map, normalMap, roughnessMap]);
  return (
    <mesh position={[0, -0.3, 3.2]} receiveShadow>
      <boxGeometry args={[14, 0.6, 12.4]} />
      <meshStandardMaterial map={map} normalMap={normalMap} roughnessMap={roughnessMap} color="#ffe6cc" normalScale={[0.7, 0.7]} roughness={0.8} />
    </mesh>
  );
}

// --- handmade glazed tiles: each one sits at a slightly different angle and shade ---
function TileWall() {
  const mesh = useRef();
  const tiles = useMemo(() => {
    const list = [];
    for (let r = 0; r < 15; r++) {
      for (let c = -18; c < 18; c++) {
        const x = (c + 0.5) * TILE;
        const y = (r + 0.5) * TILE;
        if (x > WINDOW.x0 && x < WINDOW.x1 && y > WINDOW.y0 && y < WINDOW.y1) continue;
        list.push([x, y]);
      }
    }
    return list;
  }, []);
  const geometry = useMemo(() => new RoundedBoxGeometry(TILE - 0.025, TILE - 0.025, 0.09, 3, 0.03), []);
  useLayoutEffect(() => {
    let seed = 3;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const o = new THREE.Object3D();
    const color = new THREE.Color();
    tiles.forEach(([x, y], i) => {
      o.position.set(x, y, WALL_Z - rand() * 0.012);
      o.rotation.set((rand() - 0.5) * 0.045, (rand() - 0.5) * 0.045, (rand() - 0.5) * 0.012);
      o.updateMatrix();
      mesh.current.setMatrixAt(i, o.matrix);
      color.setHSL(0.49 + rand() * 0.035, 0.62 + rand() * 0.16, 0.115 + rand() * 0.075);
      mesh.current.setColorAt(i, color);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.instanceColor.needsUpdate = true;
  }, [tiles]);

  // wall pieces around the window opening; they also block the sun everywhere else
  const D = 0.5;
  const z = WALL_Z - 0.02 - D / 2;
  const { x0, x1, y0, y1 } = WINDOW;
  const pieces = [
    [(-8 + x0) / 2, 4.5, x0 + 8, 9],
    [(8 + x1) / 2, 4.5, 8 - x1, 9],
    [(x0 + x1) / 2, y0 / 2, x1 - x0, y0],
    [(x0 + x1) / 2, (y1 + 9) / 2, x1 - x0, 9 - y1],
  ];
  return (
    <>
      <instancedMesh ref={mesh} args={[geometry, null, tiles.length]} receiveShadow frustumCulled={false}>
        <meshPhysicalMaterial roughness={0.34} clearcoat={0.45} clearcoatRoughness={0.2} envMapIntensity={0.9} />
      </instancedMesh>
      {pieces.map(([x, y, w, h], i) => (
        <mesh key={i} position={[x, y, z]} castShadow receiveShadow>
          <boxGeometry args={[w, h, D]} />
          <meshStandardMaterial color="#a89c88" roughness={0.95} />
        </mesh>
      ))}
    </>
  );
}

// --- window: painted frame, deep sill, a bright blurred garden outside ---
function Window() {
  const { x0, x1, y0, y1, xm, ym } = WINDOW;
  const w = x1 - x0;
  const h = y1 - y0;
  const paint = <meshPhysicalMaterial color="#f4ecdd" roughness={0.45} clearcoat={0.3} />;
  const z = WALL_Z - 0.2;
  const garden = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float n(vec2 p) { vec2 i = floor(p), k = fract(p); k = k * k * (3.0 - 2.0 * k);
            return mix(mix(h(i), h(i + vec2(1, 0)), k.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), k.x), k.y); }
          void main() {
            vec3 sky = mix(vec3(3.6, 2.5, 1.2), vec3(1.9, 1.9, 1.7), smoothstep(0.45, 1.0, vUv.y));
            float hedge = 0.36 + 0.16 * n(vUv * vec2(9.0, 1.0)) + 0.05 * n(vUv * vec2(26.0, 3.0));
            vec3 leaves = mix(vec3(0.07, 0.17, 0.04), vec3(0.9, 0.85, 0.16), n(vUv * 16.0) * n(vUv * 7.0 + 3.0) * 1.6);
            vec3 c = mix(leaves, sky, smoothstep(hedge - 0.05, hedge + 0.07, vUv.y));
            // out-of-focus glints between the leaves
            vec2 g = vUv * vec2(22.0, 16.0); vec2 id = floor(g);
            float r = 0.18 + 0.22 * h(id + 4.0);
            float dotMask = smoothstep(r, r - 0.08, length(fract(g) - 0.5)) * step(0.86, h(id)) * (1.0 - smoothstep(hedge, hedge + 0.1, vUv.y));
            gl_FragColor = vec4(c + vec3(0.9, 0.8, 0.35) * dotMask, 1.0);
          }`,
      }),
    []
  );
  return (
    <group>
      <mesh position={[-2.6, 2.6, -6.5]} material={garden}>
        <planeGeometry args={[15, 9]} />
      </mesh>
      {/* frame and glazing bars */}
      {[
        [xm, y0 + 0.07, w, 0.14],
        [xm, y1 - 0.07, w, 0.14],
        [x0 + 0.07, (y0 + y1) / 2, 0.14, h],
        [x1 - 0.07, (y0 + y1) / 2, 0.14, h],
        [xm, (y0 + y1) / 2, 0.09, h],
        [xm, ym, w, 0.09],
      ].map(([x, y, bw, bh], i) => (
        <RoundedBox key={i} args={[bw, bh, 0.14]} radius={0.03} smoothness={3} position={[x, y, z]} castShadow receiveShadow>
          {paint}
        </RoundedBox>
      ))}
      <RoundedBox args={[w + 0.3, 0.12, 0.75]} radius={0.04} smoothness={4} position={[xm, y0 - 0.02, WALL_Z + 0.06]} castShadow receiveShadow>
        {paint}
      </RoundedBox>
    </group>
  );
}

// --- dust drifting through the light: only visible where the sun hits it ---
const MOTES = 170;
function Dust() {
  const { geometry, material } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(MOTES * 3);
    for (let i = 0; i < MOTES; i++) {
      p[i * 3] = -3 + Math.random() * 5.5;
      p[i * 3 + 1] = 0.2 + Math.random() * 3;
      p[i * 3 + 2] = WALL_Z + 0.3 + Math.random() * 4.6;
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float time;
        varying float vGlow;
        ${SUNBEAM}
        void main() {
          vec3 p = position;
          float s = position.x * 13.0 + position.z * 7.0;
          p += vec3(sin(time * 0.21 + s), sin(time * 0.17 + s * 1.7), cos(time * 0.19 + s * 0.6)) * 0.18;
          vGlow = sunbeam(p) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(time * 0.9 + s * 3.0), 3.0));
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_PointSize = (7.0 + 6.0 * fract(s)) / -mv.z * 2.2;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vGlow;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vec3(1.0, 0.82, 0.55) * vGlow * smoothstep(1.0, 0.0, d) * 0.9, 1.0);
        }`,
    });
    return { geometry: g, material: m };
  }, []);
  useFrame(({ clock }) => {
    material.uniforms.time.value = clock.elapsedTime;
  });
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

// --- props ---
const MODEL = (name) => `${BASE}models/${name}/${name}.gltf`;
const MODELS = ['wooden_spoon', 'wooden_cutting_board', 'potted_plant_04', 'lemon', 'alarm_clock_01', 'ceramic_vase_02'];
MODELS.forEach((m) => useGLTF.preload(MODEL(m)));

function Model({ name, tint, glow, ...props }) {
  const { scene } = useGLTF(MODEL(name));
  useMemo(() => {
    scene.traverse((o) => {
      if (!o.isMesh) return;
      // the clock's glass renders as solid black here; a faint reflective film reads as glass
      if (o.material.name.endsWith('_Glass')) {
        Object.assign(o.material, { transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0, depthWrite: false });
        o.material.map = null;
        o.material.color.set('#ffffff');
        o.material.needsUpdate = true;
      }
      if (tint) o.material.color.set(tint);
      if (glow) {
        // a little of its own color back in the shade, like light soaking through the skin
        o.material.emissive.set(glow);
        o.material.emissiveMap = o.material.map;
        o.material.emissiveIntensity = 0.22;
        o.material.needsUpdate = true;
      }
    });
  }, [scene, tint, glow]);
  return <Clone object={scene} castShadow receiveShadow {...props} />;
}

function Props() {
  return (
    <>
      {/* windowsill */}
      <Model name="potted_plant_04" position={[-3.0, 0.94, WALL_Z + 0.1]} scale={5.6} rotation-y={0.6} />

      {/* left: cutting board with lemons, the rest of the eggs */}
      <group position={[-2.55, 0, -1.45]} rotation-y={0.2} scale={0.78}>
        <Model name="wooden_cutting_board" scale={[5, 5.5, 6]} />
        <Model name="lemon" tint="#ffe7a6" glow="#ffb800" position={[-0.3, 0.52, -0.1]} scale={7.6} rotation={[1.45, 0.3, 0.5]} />
        <Model name="lemon" tint="#ffe7a6" glow="#ffb800" position={[0.4, 0.5, 0.2]} scale={7} rotation={[1.6, 0.2, -1.1]} />
      </group>
      <EggCarton position={[-2.5, 0, 0.35]} rotation-y={0.3} scale={0.8} />

      {/* right: utensil crock, egg timer, ice water */}
      <group position={[2.75, 0, -2.0]}>
        <Model name="ceramic_vase_02" scale={3.5} />
        <Model name="wooden_spoon" position={[0.1, 1.35, 0]} scale={6.4} rotation={[-1.4, 0.2, -0.35]} />
        <Model name="wooden_spoon" position={[-0.12, 1.28, 0.05]} scale={6} rotation={[-1.45, -0.25, 0.4]} />
      </group>
      <Model name="alarm_clock_01" position={[2.05, 0.45, -1.0]} scale={6.8} rotation-y={-0.3} />
      <IceBowl position={[2.5, 0, 0.5]} scale={0.82} />
    </>
  );
}

// A glazed bowl of ice water, waiting for the cooked eggs.
function IceBowl(props) {
  const bowl = useMemo(() => {
    const p = [];
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * 1.35;
      p.push(new THREE.Vector2(0.3 + 0.55 * Math.sin(a), 0.06 + 0.62 * (1 - Math.cos(a)) * 1.15));
    }
    const rim = p[p.length - 1];
    p.push(new THREE.Vector2(rim.x + 0.0, rim.y + 0.045), new THREE.Vector2(rim.x - 0.05, rim.y + 0.045));
    for (let i = 14; i >= 0; i--) {
      const a = (i / 14) * 1.35;
      p.push(new THREE.Vector2(Math.max(0, 0.22 + 0.55 * Math.sin(a) - 0.01), 0.12 + 0.62 * (1 - Math.cos(a)) * 1.12));
    }
    p.push(new THREE.Vector2(0, 0.12));
    p.unshift(new THREE.Vector2(0.28, 0), new THREE.Vector2(0.31, 0.03));
    return new THREE.LatheGeometry(p, 72);
  }, []);
  const cube = useMemo(() => new RoundedBoxGeometry(0.27, 0.27, 0.27, 4, 0.06), []);
  const ice = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: '#f2fbff', roughness: 0.1, transmission: 1, thickness: 0.35, ior: 1.31, attenuationColor: new THREE.Color('#bfe6f3'), attenuationDistance: 1.2, clearcoat: 1, envMapIntensity: 1.6 }),
    []
  );
  const cubes = [
    [-0.28, 0.1, 0.4], [0.06, 0.28, 1.1], [0.34, 0.02, 0.2], [-0.02, -0.06, 0.8], [-0.3, -0.26, 1.4], [0.2, -0.32, 0.5], [-0.42, 0.38, 0.9],
  ];
  return (
    <group {...props}>
      <mesh geometry={bowl} castShadow receiveShadow>
        <meshPhysicalMaterial color="#f2eadb" roughness={0.3} clearcoat={0.9} clearcoatRoughness={0.1} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.53, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.72, 48]} />
        <meshPhysicalMaterial color="#8db9c0" roughness={0.04} envMapIntensity={1.5} />
      </mesh>
      {cubes.map(([x, z, r], i) => (
        <mesh key={i} geometry={cube} material={ice} position={[x, 0.55 + (i % 3) * 0.03, z]} rotation={[r * 0.5, r * 2.3, r * 0.7]} castShadow />
      ))}
    </group>
  );
}

// The shape and shell shared by every egg in the kitchen. Long axis is y.
export function makeEggGeometry(scale = 0.32) {
  const pts = [];
  for (let k = 0; k <= 40; k++) {
    const v = k / 40;
    const y = -Math.cos(v * Math.PI);
    pts.push(new THREE.Vector2(Math.sin(v * Math.PI) * (1 - 0.14 * y) * 0.76, y));
  }
  const g = new THREE.LatheGeometry(pts, 64);
  g.scale(scale, scale, scale);
  return g;
}

/** Warm white shell with light glowing softly through the thin edges. */
export function makeEggMaterial(color = '#fbf1e4') {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, sheen: 0.35, sheenColor: '#fff3e2' });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.2);
       outgoingLight += diffuseColor.rgb * vec3(1.0, 0.5, 0.26) * edge * 0.3;
       #include <opaque_fragment>`
    );
  };
  return m;
}

// Pressed-paper carton for six, two already in the pot.
function EggCarton(props) {
  const P = 0.6;
  const tray = useMemo(() => {
    const W = P * 3 + 0.12;
    const D = P * 2 + 0.12;
    const g = new THREE.PlaneGeometry(W, D, 110, 76);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const smooth = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const cx = (Math.min(2, Math.max(0, Math.floor(x / P + 1.5))) - 1) * P;
      const cz = (Math.min(1, Math.max(0, Math.floor(z / P + 1))) - 0.5) * P;
      const d = Math.hypot(x - cx, z - cz);
      let y = 0.1 + 0.26 * smooth(0.12, 0.29, d) + 0.12 * smooth(0.32, 0.42, d);
      const edge = Math.min(W / 2 - Math.abs(x), D / 2 - Math.abs(z));
      y *= smooth(0.0, 0.045, edge);
      y += (Math.sin(x * 83.1) * Math.sin(z * 71.7) + Math.sin(x * 41.3 + z * 57.9)) * 0.0022; // pulp texture
      pos.setY(i, y);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const eggGeo = useMemo(() => makeEggGeometry(), []);
  const white = useMemo(() => makeEggMaterial(), []);
  const brown = useMemo(() => makeEggMaterial('#dca27a'), []);
  const eggs = [
    [-1, -0.5, white, 0.06], [0, -0.5, brown, -0.05], [1, -0.5, white, 0.08], [-1, 0.5, brown, -0.08],
  ];
  return (
    <group {...props}>
      <mesh geometry={tray} castShadow receiveShadow>
        <meshStandardMaterial color="#8f9aa0" roughness={1} side={THREE.DoubleSide} />
      </mesh>
      {eggs.map(([i, j, mat, tilt], k) => (
        <mesh key={k} geometry={eggGeo} material={mat} position={[i * P, 0.41, j * P]} rotation={[tilt, k, tilt * 1.4]} castShadow receiveShadow />
      ))}
    </group>
  );
}

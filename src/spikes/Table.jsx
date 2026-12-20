import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BOWL, PLATE } from './dims.js';
import { withThermal } from './thermal.js';

const CUBES = [[-0.5, 0.1, 0.4], [-0.1, 0.5, 1.1], [0.5, 0.2, 0.2], [0.42, -0.32, 0.8], [-0.36, -0.4, 1.4], [0.06, -0.54, 0.5], [0.3, 0.52, 0.9]];

// The ice bath and the plate, resting on the page next to the pot.
export function Table({ game }) {
  // The plate slides in once there is an egg to put on it.
  const dish = useRef();
  const slide = useRef(1);
  const early = () => ['start', 'pour', 'boil'].includes(game.step);
  const bowlRef = useRef();
  const bowlSlide = useRef(early() ? 1 : 0);
  const cubeRefs = useRef([]);
  const wake = useRef();
  const current = useRef(0);
  const lastHit = useRef(0);
  useFrame(({ clock }, dt) => {
    const turn = game.eggs?.[game.focus]?.ice?.turn ?? 0;
    current.current += (turn - current.current) * Math.min(1, dt * 6);
    const angle = current.current * 0.32;
    const speed = Math.min(1, Math.abs(turn - current.current) * 2);
    wake.current.visible = game.step === 'ice' && speed > 0.04;
    wake.current.rotation.y = -current.current;
    for (const arc of wake.current.children) arc.material.opacity = speed * 0.58;
    // ice cubes get nudged aside by the egg as you slide it around
    const egg = game.iceEgg;
    cubeRefs.current.forEach((m, i) => {
      if (!m) return;
      const [a, b, r0] = CUBES[i];
      const x = a * Math.cos(angle) - b * Math.sin(angle);
      const z = b * Math.cos(angle) + a * Math.sin(angle);
      m.rotation.y = r0 * 2.3 - angle;
      m.position.y = 0.5 + (i % 3) * 0.025 + speed * 0.034 * Math.sin(i + clock.elapsedTime * 9);
      let tx = x;
      let tz = z;
      if (egg && game.step === 'ice') {
        const dx = x - (egg.x - BOWL[0]);
        const dz = z - (egg.z - BOWL[2]);
        const d = Math.hypot(dx, dz);
        if (d < 0.36) {
          if (speed > 0.1 && clock.elapsedTime > lastHit.current + 0.21) {
            lastHit.current = clock.elapsedTime;
            game.audio?.ice();
          }
          const push = (0.36 - Math.max(d, 0.001)) / Math.max(d, 0.001);
          tx += dx * push;
          tz += dz * push;
          const r = Math.hypot(tx, tz);
          if (r > 0.62) (tx *= 0.62 / r), (tz *= 0.62 / r);
        }
      }
      const k = 1 - Math.exp(-Math.min(dt, 0.1) * 9);
      m.position.x += (tx - m.position.x) * k;
      m.position.z += (tz - m.position.z) * k;
    });
    const wanted = ['ice', 'peel', 'open', 'result'].includes(game.step);
    slide.current += ((wanted ? 0 : 1) - slide.current) * (1 - Math.exp(-Math.min(dt, 0.1) * 3));
    bowlSlide.current += ((early() ? 1 : 0) - bowlSlide.current) * (1 - Math.exp(-Math.min(dt, 0.1) * 3));
    bowlRef.current.position.x = BOWL[0] + bowlSlide.current * 6;
    bowlRef.current.visible = bowlSlide.current < 0.97;
    dish.current.position.x = PLATE[0] + slide.current * 6;
    dish.current.visible = slide.current < 0.97;
  });
  const bowl = useMemo(() => {
    const p = [new THREE.Vector2(0.28, 0), new THREE.Vector2(0.31, 0.03)];
    const curve = (r, y, k) => {
      for (let i = 0; i <= 16; i++) {
        const a = ((k > 0 ? i : 16 - i) / 16) * 1.35;
        p.push(new THREE.Vector2(r + 0.6 * Math.sin(a), y + 0.7 * (1 - Math.cos(a))));
      }
    };
    curve(0.3, 0.05, 1);
    p.push(new THREE.Vector2(0.885, 0.64), new THREE.Vector2(0.83, 0.64));
    curve(0.23, 0.1, -1);
    p.push(new THREE.Vector2(0, 0.1));
    return new THREE.LatheGeometry(p, 80);
  }, []);
  const plate = useMemo(
    () => new THREE.LatheGeometry([[0, 0.05], [0.62, 0.05], [0.95, 0.11], [1.0, 0.1], [0.98, 0.08], [0.6, 0], [0, 0]].reverse().map(([x, y]) => new THREE.Vector2(x, y)), 80),
    []
  );
  const cube = useMemo(() => new RoundedBoxGeometry(0.25, 0.25, 0.25, 4, 0.055), []);
  const [glaze, blue, water, ice] = useMemo(
    () => [
      withThermal(new THREE.MeshPhysicalMaterial({ color: '#f4ecdc', roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.1, side: THREE.DoubleSide }), '62.0'),
      withThermal(new THREE.MeshPhysicalMaterial({ color: '#2a63b0', roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.12, side: THREE.DoubleSide }), '72.0'), // so a pale egg stands out
      withThermal(new THREE.MeshPhysicalMaterial({ color: '#6fb9c6', roughness: 0.05, envMapIntensity: 0.7 }), '40.0'),
      withThermal(new THREE.MeshPhysicalMaterial({ color: '#f0fbff', roughness: 0.1, transmission: 1, thickness: 0.3, ior: 1.31, attenuationColor: new THREE.Color('#bfe6f3'), attenuationDistance: 1.4, clearcoat: 1 }), '40.0'),
    ],
    []
  );
  return (
    <>
      <group ref={bowlRef} position={BOWL}>
        <mesh geometry={bowl} material={glaze} castShadow receiveShadow />
        <mesh position={[0, 0.48, 0]} rotation-x={-Math.PI / 2} material={water} receiveShadow>
          <circleGeometry args={[0.79, 56]} />
        </mesh>
        <group ref={wake} position-y={0.492}>
          {[0.36, 0.56, 0.68].map((radius, i) => (
            <mesh key={i} rotation-x={-Math.PI / 2}>
              <ringGeometry args={[radius, radius + 0.013, 40, 1, 2 * i, 1.6]} />
              <meshBasicMaterial transparent color="#edffff" depthWrite={false} />
            </mesh>
          ))}
        </group>
        {CUBES.map(([x, z, r], i) => (
          <mesh key={i} ref={(m) => (cubeRefs.current[i] = m)} geometry={cube} material={ice} position={[x, 0.5 + (i % 3) * 0.025, z]} rotation={[r * 0.5, r * 2.3, r * 0.7]} castShadow />
        ))}
      </group>
      <mesh ref={dish} geometry={plate} material={blue} position={PLATE} castShadow receiveShadow />
    </>
  );
}

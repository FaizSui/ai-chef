import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function skimmer() {
  const shape = new THREE.Shape();
  shape.absellipse(0, 0, 0.395, 0.325, 0, 2 * Math.PI, false);
  for (let i = -3; i <= 3; i++) {
    const slot = new THREE.Path();
    slot.absellipse(i * 0.09, 0, 0.022, 0.245 - i * i * 0.014, 0, 2 * Math.PI, true);
    shape.holes.push(slot);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelSize: 0.003, bevelThickness: 0.004, curveSegments: 16 });
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setZ(i, p.getZ(i) + 0.105 * ((p.getX(i) / 0.395) ** 2 + (p.getY(i) / 0.325) ** 2));
  }
  geo.computeVertexNormals();
  return geo.rotateX(-Math.PI / 2);
}

function blade() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.45, 0.15);
  shape.quadraticCurveTo(-0.34, 0, -0.06, 0);
  shape.lineTo(0.36, 0);
  shape.lineTo(0.36, 0.18);
  shape.quadraticCurveTo(-0.19, 0.21, -0.45, 0.15);
  return new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelSize: 0.006, bevelThickness: 0.005 })
    .translate(0, 0, -0.008).rotateY(-Math.PI / 2);
}

export function Utensils({ game, still, grab }) {
  const spoon = useRef();
  const knife = useRef();
  const [bowl, edge, grip, shaft, steel] = useMemo(() => [
    skimmer(), blade(), new RoundedBoxGeometry(0.095, 0.108, 0.5, 4, 0.042),
    new RoundedBoxGeometry(1.35, 0.036, 0.085, 3, 0.016),
    new THREE.MeshStandardMaterial({ color: '#dce9f1', metalness: 0.76, roughness: 0.22 }),
  ], []);
  useFrame(({ clock, size }) => {
    const e = game.eggs.find((o) => ['held', 'lowering', 'tossed', 'falling', 'toBowl', 'cooling', 'ready'].includes(o.state));
    const s = spoon.current;
    s.visible = Boolean(e && game.look < 0.5 && game.step !== 'peel');
    if (s.visible) {
      const tilt = still ? 0 : e.state === 'lowering' ? 0.19 + e.u * 0.34 : e.state === 'falling' ? 0.53 : Math.sin(clock.elapsedTime * 6) * 0.028 + e.depth * 0.19;
      s.position.copy(e.pos);
      s.position.y -= 0.255;
      if (e.state === 'lowering') s.position.x += e.u * 0.22;
      const inIce = e.state === 'cooling' || e.state === 'ready';
      s.rotation.set(0, inIce && size.width < size.height ? 1.22 : -0.21, tilt);
    }
    const active = game.eggs[game.focus];
    const k = knife.current;
    k.visible = game.look < 0.5 && game.step === 'open' && active?.state === 'plated' && active.split < 0.35;
    if (k.visible) {
      const u = active.cut;
      k.position.copy(active.pos);
      k.position.x += active.offset + (active.drift ?? 0);
      k.rotation.y = -(active.drift ?? 0) * 1.6; // a wandering hand twists the blade
      k.position.y = 0.565 - 0.507 * u + active.split * 1.6;
      k.position.z += (u - 0.5) * 0.18;
      k.rotation.x = -0.17 * (1 - u);
      k.rotation.z = -0.23 * (1 - u);
    }
  });
  const take = (event) => {
    if (game.focus >= 0) grab(game.focus)(event);
  };
  return <>
    <group ref={spoon} visible={false} onPointerDown={take}>
      <mesh geometry={bowl} material={steel} castShadow />
      <group position={[0.35, 0.094, 0]} rotation-z={0.46}>
        <mesh geometry={shaft} position-x={0.66} material={steel} castShadow />
        <mesh geometry={grip} rotation-y={Math.PI / 2} position-x={1.14} castShadow>
          <meshPhysicalMaterial color="#ce251d" clearcoat={0.9} />
        </mesh>
      </group>
    </group>
    <group ref={knife} visible={false} onPointerDown={take}>
      <mesh geometry={edge} material={steel} castShadow />
      <mesh position={[0, 0.13, 0.36]} material={steel}><boxGeometry args={[0.072, 0.096, 0.09]} /></mesh>
      <mesh geometry={grip} position={[0, 0.13, 0.65]} castShadow>
        <meshPhysicalMaterial color="#d9271b" clearcoat={0.95} roughness={0.26} />
      </mesh>
      {[0.5, 0.78].map((z) => (
        <mesh key={z} position={[0, 0.184, z]} material={steel}><cylinderGeometry args={[0.016, 0.016, 0.005, 16]} /></mesh>
      ))}
    </group>
  </>;
}

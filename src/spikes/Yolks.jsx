import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

const smooth = THREE.MathUtils.smoothstep;
const colors = { 'runny-white': '#ff9e00', jammy: '#ff9700', fudgy: '#ffae23', hard: '#ffcf67', green: '#eac472' };

// Keep the top of the stream on the cut face, then turn it toward the plate.
// Reuse a single tube buffer as the leading edge advances.
function streamGeometry() {
  const geometry = new THREE.PlaneGeometry(1, 1, 12, 24);
  geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
  return geometry;
}

function drain(geometry, progress, lipY, lipZ, side) {
  const pos = geometry.attributes.position;
  for (let row = 0; row <= 24; row++) {
    const t = progress * row / 24;
    const down = Math.min(1, t / 0.75);
    const drop = Math.max(0, t * 4 - 3);
    const width = (0.078 - 0.042 * Math.sin(t * Math.PI)) * (1 - smooth(row, 20, 24));
    for (let col = 0; col <= 12; col++) {
      const a = col * Math.PI / 6;
      const depth = 0.023 * Math.sin(a);
      pos.setXYZ(row * 13 + col, side * 0.035 * t + width * Math.cos(a),
        0.275 + (lipY - 0.275) * down + (0.055 - lipY) * drop + depth * (1 - drop),
        0.068 + (lipZ - 0.068) * down + 0.046 * drop + depth);
    }
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
}

export function Yolk({ game, side, still }) {
  const root = useRef();
  const dome = useRef();
  const trail = useRef();
  const pool = useRef();
  const crumbs = useRef();
  const time = useRef(0);
  const last = useRef('');
  const [liquid, tube] = useMemo(() => [
    new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide }), streamGeometry(),
  ], []);
  useFrame((_, dt) => {
    const e = game.eggs[game.focus];
    const visible = e?.state === 'open';
    root.current.visible = visible && game.look < 0.5;
    if (!visible) time.current = 0;
    if (!root.current.visible) return;
    // the right half turns over to show the egg that stopped cooking
    const flipped = side > 0 && e.flip > 0.5 && e.before;
    const kind = flipped ? e.before.kind : e.result;
    root.current.scale.x = side > 0 ? Math.max(0.03, Math.abs(Math.cos(Math.PI * (e.flip || 0)))) : 1;
    if (last.current !== kind) time.current = 0;
    const loose = kind === 'runny-white';
    const flows = loose || kind === 'jammy';
    const firm = kind === 'hard' || kind === 'green';
    const t = time.current = still ? 2 : Math.min(2, time.current + Math.min(dt, 0.05));
    const pour = smooth(t, 0.05, loose ? 0.48 : 0.85);
    const puddle = smooth(t, loose ? 0.36 : 0.67, 1.65);
    const pitch = 0.85 + 0.4 * game.above;
    const lipY = (loose ? 0.248 : 0.3) - 0.304 * Math.cos(pitch);
    const lipZ = 0.304 * Math.sin(pitch) + 0.018;
    root.current.position.set(e.pos.x + side * 0.265, 0, e.pos.z);
    if (last.current !== kind) {
      last.current = kind;
      liquid.color.set(colors[kind]);
      liquid.needsUpdate = true;
    }
    liquid.roughness = firm ? 0.95 : flows ? 0.17 : 0.34;
    liquid.clearcoat = firm ? 0 : 0.6;
    dome.current.rotation.x = -pitch;
    dome.current.position.y = loose ? 0.248 : 0.3;
    const wobble = still || firm ? 0 : Math.sin(t * 17) * Math.exp(-t * 4) * 0.024;
    const uneven = flipped ? 0 : e.offset + (e.lean ?? 0) * 0.12; // the bigger half shows more yolk
    dome.current.scale.set(0.14 - Math.abs(uneven) * 0.26, 0.18, (firm ? 0.029 : flows ? 0.09 - 0.047 * pour : 0.085) + wobble);
    dome.current.scale.x *= 1 - side * uneven * 2.2;
    if (kind === 'green') dome.current.scale.multiplyScalar(0.79);
    trail.current.visible = flows && pour > 0;
    pool.current.visible = flows && puddle > 0;
    if (flows) {
      if (tube.userData.pour !== pour || tube.userData.y !== lipY) {
        drain(tube, pour, lipY, lipZ, side);
        tube.userData.pour = pour;
        tube.userData.y = lipY;
      }
      pool.current.position.set(side * 0.034, 0.054, lipZ + 0.04 + puddle * 0.049);
      pool.current.scale.set(puddle * (loose ? 0.205 : 0.142), 0.019, puddle * (side > 0 ? 0.126 : 0.158));
    }
    crumbs.current.visible = firm;
    if (firm && crumbs.current.userData.time !== t) {
      crumbs.current.userData.time = t;
      crumbs.current.children.forEach((crumb, i) => {
        const u = smooth(t, i * 0.035, 0.47 + i * 0.035);
        crumb.position.set(Math.sin(4 * i + side) * (0.055 + u * 0.12), 0.29 - u * 0.226 + Math.abs(Math.sin(2 * u * Math.PI)) * 0.032, 0.1 + u * (0.17 + 0.056 * (i % 4)));
      });
    }
  });
  return (
    <group ref={root} visible={false}>
      <mesh ref={dome} material={liquid}><sphereGeometry args={[1, 40, 24]} /></mesh>
      <mesh ref={trail} geometry={tube} material={liquid} frustumCulled={false} />
      <group ref={pool}>
        <mesh material={liquid}><sphereGeometry args={[1, 32, 16]} /></mesh>
        <mesh material={liquid} position={[0.6 * side, -0.12, 0.32]} scale={0.57}><sphereGeometry args={[1, 24, 12]} /></mesh>
      </group>
      <group ref={crumbs}>
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={i} material={liquid} rotation={[i, 3 * i, 0]} castShadow>
            <icosahedronGeometry args={[0.009 + (i % 3) * 0.004]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

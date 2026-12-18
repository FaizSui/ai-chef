import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { THERMAL, THERMAL_GLSL, thermalUniforms, withThermal } from './thermal.js';
import { FLOOR_Y, POT_H, R_IN, SURFACE_Y } from './dims.js';

// "Look inside": the red enamel drains away from the top and leaves glass, so
// you can see bubbles rise and heat move into the eggs.

export const CUT = { value: POT_H + 0.1 }; // enamel above this height is hidden
const CUT_LOW = 0.13; // the base stays solid

/** Eases the two views toward their targets, and the enamel line with them. */
export function useViews(game) {
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.05) / 0.9;
    game.look += THREE.MathUtils.clamp(game.lookTarget - game.look, -step, step);
    game.above += THREE.MathUtils.clamp(game.aboveTarget - game.above, -step, step);
    const k = THREE.MathUtils.smoothstep(game.look, 0, 1);
    THERMAL.value = k;
    CUT.value = THREE.MathUtils.lerp(POT_H + 0.1, CUT_LOW, k);
  });
}

const glassFragment = /* glsl */ `
  ${THERMAL_GLSL}
  uniform float cut;
  uniform float strength;
  varying vec3 vN;
  varying vec3 vW;
  varying float vY;
  void main() {
    if (vY < cut) discard;
    vec3 ray = normalize(vW - cameraPosition);
    vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
    float edge = pow(clamp(1.0 - abs(dot(n, ray)), 0.0, 1.0), 2.6);
    // a four-pane window reflected in the glass, like the one on the enamel
    vec3 r = reflect(ray, n);
    vec3 at = normalize(vec3(-5.2, 0.5, 2.2));
    vec2 q = vec2(dot(r, normalize(vec3(0.39, 0.0, 0.92))), r.y - 0.12) / max(dot(r, at), 0.05);
    vec2 pane = smoothstep(vec2(0.02), vec2(0.035), abs(q)) * (1.0 - smoothstep(vec2(0.17), vec2(0.19), abs(q)));
    float glint = pane.x * pane.y * step(0.3, dot(r, at)) * step(n.x, 0.0) * (gl_FrontFacing ? 1.0 : 0.0);
    float a = (0.045 + 0.6 * edge) * strength + glint * 0.3;
    glint *= 1.0 - thermal;
    vec3 c = mix(vec3(0.72, 0.95, 0.98), vec3(1.15, 1.08, 0.95), glint);
    gl_FragColor = vec4(mix(c, heatColor(waterF * 0.9 + 90.0 * burnerHeat * smoothstep(0.4, 0.1, vY)), thermal), a);
  }
`;
const vertex = /* glsl */ `
  varying vec3 vN;
  varying vec3 vW;
  varying float vY;
  void main() {
    vY = position.y;
    vN = normalize(mat3(modelMatrix) * normal);
    vW = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }
`;

export function GlassPot({ game }) {
  const group = useRef();
  const wall = useMemo(() => {
    const pts = [];
    for (let k = 0; k <= 16; k++) {
      const v = k / 16;
      pts.push(new THREE.Vector2(R_IN + 0.09 + 0.07 * Math.sin(v * Math.PI), 0.12 + v * (POT_H - 0.2)));
    }
    return new THREE.LatheGeometry(pts, 96);
  }, []);
  const [back, front, water] = useMemo(() => {
    const glass = (side, strength) =>
      new THREE.ShaderMaterial({ uniforms: { cut: CUT, strength: { value: strength }, ...thermalUniforms() }, vertexShader: vertex, fragmentShader: glassFragment, transparent: true, depthWrite: false, side });
    return [
      glass(THREE.BackSide, 0.55),
      glass(THREE.FrontSide, 1),
      // The body of water seen from the side: denser where you look through more of it.
      new THREE.ShaderMaterial({
        uniforms: { cut: CUT, ...thermalUniforms() },
        vertexShader: vertex,
        fragmentShader: /* glsl */ `
          ${THERMAL_GLSL}
          uniform float cut;
          varying vec3 vN;
          varying vec3 vW;
          varying float vY;
          void main() {
            if (vY < cut) discard;
            vec3 ray = normalize(vW - cameraPosition);
            float through = abs(dot(normalize(vN.xz), normalize(ray.xz))) * 2.0;
            float a = 1.0 - exp(-through * 0.24);
            float top = smoothstep(${(SURFACE_Y - 0.035).toFixed(3)}, ${SURFACE_Y.toFixed(3)}, vY);
            vec3 c = mix(vec3(0.06, 0.4, 0.46), vec3(0.16, 0.56, 0.6), smoothstep(0.1, 0.84, vY));
            c = mix(c, vec3(0.8, 0.97, 0.98), top * 0.7);
            gl_FragColor = vec4(mix(c, heatColor(waterF - 34.0), thermal), mix(a + top * 0.35, 0.2 + top * 0.4, thermal));
          }`,
        transparent: true,
        depthWrite: false,
      }),
    ];
  }, []);
  const base = useMemo(() => withThermal(new THREE.MeshStandardMaterial({ color: '#7d1712', roughness: 0.5 }), 'mix(waterF, 330.0, burnerHeat)'), []);
  useFrame(() => {
    group.current.visible = game.look > 0.001;
  });
  const depth = SURFACE_Y - FLOOR_Y;
  return (
    <group ref={group} visible={false}>
      <mesh geometry={wall} material={back} renderOrder={2} />
      <mesh material={water} renderOrder={5} position={[0, 0, 0]}>
        <WaterBody depth={depth} />
      </mesh>
      <mesh geometry={wall} material={front} renderOrder={6} />
      {/* closes the cut edge of the solid base */}
      <mesh position={[0, CUT_LOW - 0.002, 0]} rotation-x={-Math.PI / 2} material={base} receiveShadow>
        <ringGeometry args={[R_IN - 0.08, R_IN + 0.085, 96]} />
      </mesh>
    </group>
  );
}

// A cylinder whose own y coordinates match the pot's, so the shaders can share heights.
function WaterBody({ depth }) {
  const geometry = useMemo(() => {
    const g = new THREE.CylinderGeometry(R_IN - 0.012, R_IN - 0.012, depth, 96, 1, true);
    g.translate(0, FLOOR_Y + depth / 2, 0);
    return g;
  }, [depth]);
  return <primitive object={geometry} attach="geometry" />;
}

import * as THREE from 'three';

// The shape and shell shared by every egg. Long axis is y.
export function makeEggGeometry(scale = 0.32, from = 0, sweep = Math.PI * 2, rings = 40, around = 64) {
  const pts = [];
  for (let k = 0; k <= rings; k++) {
    const v = k / rings;
    const y = -Math.cos(v * Math.PI);
    pts.push(new THREE.Vector2(Math.sin(v * Math.PI) * (1 - 0.14 * y) * 0.76, y));
  }
  const g = new THREE.LatheGeometry(pts, around, from, sweep);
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

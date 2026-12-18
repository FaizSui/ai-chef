import * as THREE from 'three';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';

// Water surface physics on the GPU: a height field where each cell pulls toward
// its neighbours, so ripples spread, bounce off the pot wall and fade out.
// Adapted from the three.js "webgl_gpgpu_water" example (MIT).
// Objects moving through the water push it aside using the column-volume method
// from threejs-water (MIT, (c) 2011 Evan Wallace, (c) 2026 Yong Su):
// https://github.com/jeantimex/threejs-water

import { THERMAL_GLSL, thermalUniforms } from './thermal.js';

export const SIM = 128; // cells per side
export const MAX_DROPS = 16;
export const MAX_OBJECTS = 3;

const heightmapFrag = /* glsl */ `
  #include <common>
  uniform vec4 drops[${MAX_DROPS}]; // x, y in uv space, radius in uv, strength
  uniform float damping;
  uniform vec4 oldObjects[${MAX_OBJECTS}]; // x, height above the surface, z, radius (0 = unused)
  uniform vec4 newObjects[${MAX_OBJECTS}];
  // How tall a column of water a ball displaces at this spot.
  float displaced(vec2 p, vec4 o) {
    float dy = o.w * exp(-pow(length(vec3(p.x - o.x, o.y, p.y - o.z)) / o.w * 1.5, 6.0));
    float lo = min(0.0, o.y - dy);
    float hi = min(max(0.0, o.y + dy), lo + 2.0 * dy);
    return hi - lo;
  }
  void main() {
    vec2 cell = 1.0 / resolution.xy;
    vec2 uv = gl_FragCoord.xy * cell;
    vec4 h = texture2D(heightmap, uv);
    float n = texture2D(heightmap, uv + vec2(0.0, cell.y)).x;
    float s = texture2D(heightmap, uv - vec2(0.0, cell.y)).x;
    float e = texture2D(heightmap, uv + vec2(cell.x, 0.0)).x;
    float w = texture2D(heightmap, uv - vec2(cell.x, 0.0)).x;
    float next = ((n + s + e + w) * 0.5 - h.y) * damping;
    for (int i = 0; i < ${MAX_DROPS}; i++) {
      vec4 d = drops[i];
      if (d.w == 0.0) continue;
      float phase = clamp(length(uv - d.xy) / d.z, 0.0, 1.0) * PI;
      next += (cos(phase) + 1.0) * 0.5 * d.w;
    }
    vec2 p = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0); // pot coordinates, -1 to 1
    for (int i = 0; i < ${MAX_OBJECTS}; i++) {
      if (newObjects[i].w > 0.0) next += (displaced(p, newObjects[i]) - displaced(p, oldObjects[i])) * -0.16;
    }
    // The pot is round: cells outside it stay flat, which makes ripples bounce off the wall.
    if (length(uv - 0.5) > 0.49) next = 0.0;
    gl_FragColor = vec4(next, h.x, 0.0, 1.0);
  }
`;

export function createWaterSim(renderer) {
  const gpu = new GPUComputationRenderer(SIM, SIM, renderer);
  const initial = gpu.createTexture();
  const variable = gpu.addVariable('heightmap', heightmapFrag, initial);
  gpu.setVariableDependencies(variable, [variable]);
  const drops = Array.from({ length: MAX_DROPS }, () => new THREE.Vector4());
  variable.material.uniforms.drops = { value: drops };
  variable.material.uniforms.damping = { value: 0.988 };
  const oldObjects = Array.from({ length: MAX_OBJECTS }, () => new THREE.Vector4());
  const newObjects = Array.from({ length: MAX_OBJECTS }, () => new THREE.Vector4());
  variable.material.uniforms.oldObjects = { value: oldObjects };
  variable.material.uniforms.newObjects = { value: newObjects };
  const error = gpu.init();
  if (error) console.error(error);

  const queue = [];
  return {
    /** Push a disturbance. u, v in 0..1 across the pot; strength in world units (negative pushes down). */
    drop(u, v, radius, strength) {
      if (queue.length < MAX_DROPS) queue.push([u, v, radius, strength]);
    },
    /** Tell the water where object i is now (y measured from the surface). radius 0 removes it. */
    moveObject(i, x, y, z, radius) {
      const n = newObjects[i];
      oldObjects[i].copy(n.w > 0 && radius > 0 ? n : n.set(x, y, z, radius));
      n.set(x, y, z, radius);
    },
    step() {
      for (let i = 0; i < MAX_DROPS; i++) {
        const d = queue[i];
        drops[i].set(d ? d[0] : 0, d ? d[1] : 0, d ? d[2] : 1, d ? d[3] : 0);
      }
      queue.length = 0;
      gpu.compute();
    },
    get texture() {
      return gpu.getCurrentRenderTarget(variable).texture;
    },
    dispose() {
      gpu.dispose();
    },
  };
}

// --- Water surface material: a glass-like physical material whose vertices and
// normals come from the height field, so it refracts what's under it.
export function makeWaterMaterial(bounds) {
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.04,
    metalness: 0,
    transmission: 1,
    ior: 1.333,
    thickness: 0.06, // small, so screen-space refraction doesn't pull in the pot wall
    attenuationColor: new THREE.Color('#cfe8ee'),
    attenuationDistance: 2.5,
    specularIntensity: 1,
    envMapIntensity: 1.2,
  });
  material.userData.heightmap = { value: null };
  // add to (don't replace) three.js's own defines, which switch on the physical features
  material.defines = { ...material.defines, USE_UV: '', SIM: SIM.toFixed(1), BOUNDS: bounds.toFixed(3) };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.heightmap = material.userData.heightmap;
    Object.assign(shader.uniforms, thermalUniforms());
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D heightmap;')
      .replace(
        '#include <beginnormal_vertex>',
        `vec2 cell = vec2(1.0 / SIM);
         vec3 objectNormal = normalize(vec3(
           (texture2D(heightmap, uv - vec2(cell.x, 0.0)).x - texture2D(heightmap, uv + vec2(cell.x, 0.0)).x) * SIM / BOUNDS,
           (texture2D(heightmap, uv - vec2(0.0, cell.y)).x - texture2D(heightmap, uv + vec2(0.0, cell.y)).x) * SIM / BOUNDS,
           1.0));
         #ifdef USE_TANGENT
           vec3 objectTangent = vec3(tangent.xyz);
         #endif`
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.xy, texture2D(heightmap, uv).x);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${THERMAL_GLSL}`)
      .replace(
        '#include <opaque_fragment>',
        `float facing = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
         outgoingLight = mix(outgoingLight, heatColor(waterF) * (0.45 + 0.55 * facing), thermal * 0.62);
         #include <opaque_fragment>`
      )
      .replace(
      '#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\nif (length(vUv - 0.5) > 0.493) discard;'
    );
  };
  return material;
}

// --- Caustics: bend a grid of light rays through the moving surface and see
// where they land on the pot floor. Where rays bunch up, the floor gets
// brighter. Same idea as Evan Wallace's WebGL Water.
export function createCaustics(renderer, { bounds, surfaceY, floorY, size = 512, light = new THREE.Vector3(1.8, -6, -1.4).normalize() }) {
  const target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geometry = new THREE.PlaneGeometry(1, 1, SIM * 2 - 1, SIM * 2 - 1);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      heightmap: { value: null },
      light: { value: light }, // direction the key light travels
    },
    defines: { SIM: SIM.toFixed(1), BOUNDS: bounds.toFixed(3), SURFACE: surfaceY.toFixed(3), FLOOR: floorY.toFixed(3) },
    vertexShader: /* glsl */ `
      uniform sampler2D heightmap;
      uniform vec3 light;
      varying vec3 oldPos;
      varying vec3 newPos;
      varying vec2 vUv;
      vec3 hit(vec3 origin, vec3 dir) {
        float t = (FLOOR - origin.y) / dir.y;
        return origin + dir * t;
      }
      void main() {
        vUv = uv;
        vec2 cell = vec2(1.0 / SIM);
        float h = texture2D(heightmap, uv).x;
        // height-field gradient → surface normal (world: x right, y up, z toward viewer)
        float dx = (texture2D(heightmap, uv + vec2(cell.x, 0.0)).x - texture2D(heightmap, uv - vec2(cell.x, 0.0)).x) * SIM / BOUNDS;
        float dz = (texture2D(heightmap, uv + vec2(0.0, cell.y)).x - texture2D(heightmap, uv - vec2(0.0, cell.y)).x) * SIM / BOUNDS;
        vec3 normal = normalize(vec3(-dx, 1.0, dz));
        vec3 p = vec3((uv.x - 0.5) * BOUNDS, SURFACE + h, -(uv.y - 0.5) * BOUNDS);
        vec3 flatP = vec3(p.x, SURFACE, p.z);
        oldPos = hit(flatP, refract(light, vec3(0.0, 1.0, 0.0), 1.0 / 1.333));
        newPos = hit(p, refract(light, normal, 1.0 / 1.333));
        // draw where the ray lands, in floor texture space
        gl_Position = vec4(newPos.x / (BOUNDS * 0.5), -newPos.z / (BOUNDS * 0.5), 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 oldPos;
      varying vec3 newPos;
      varying vec2 vUv;
      void main() {
        if (length(vUv - 0.5) > 0.49) discard;
        float oldArea = length(dFdx(oldPos)) * length(dFdy(oldPos));
        float newArea = length(dFdx(newPos)) * length(dFdy(newPos));
        float intensity = min(oldArea / max(newArea, 1e-7), 30.0); // keep a perfect focus from overflowing
        gl_FragColor = vec4(vec3(intensity * 0.22), 1.0);
      }
    `,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  scene.add(new THREE.Mesh(geometry, material));

  return {
    texture: target.texture,
    render(heightmap) {
      material.uniforms.heightmap.value = heightmap;
      const prev = renderer.getRenderTarget();
      const clear = renderer.getClearColor(new THREE.Color());
      const alpha = renderer.getClearAlpha();
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(prev);
      renderer.setClearColor(clear, alpha);
    },
    dispose() {
      target.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}

/** A floor material that adds the caustics texture on top of normal lighting. */
export function makeFloorMaterial(causticsTexture, bounds, params, speckleGlsl = '', enamel = 'vec3(0.9)', speckleScale = 40) {
  const material = new THREE.MeshStandardMaterial(params);
  material.userData.strength = { value: 1 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.caustics = { value: causticsTexture };
    shader.uniforms.causticStrength = material.userData.strength;
    Object.assign(shader.uniforms, thermalUniforms());
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D caustics;\nuniform float causticStrength;\nvarying vec3 vWorld;\n' + THERMAL_GLSL + speckleGlsl)
      .replace(
        '#include <color_fragment>',
        speckleGlsl
          ? `#include <color_fragment>
             // enamel speckles (enamelColor comes from the speckle GLSL passed in), plus a faint tint from the water
             diffuseColor.rgb = enamelColor(${enamel}, vWorld.xz * ${speckleScale.toFixed(1)}) * mix(vec3(1.0), vec3(0.3, 0.66, 0.7), causticStrength); // deep enough to read as water; the eggs stay white`
          : '#include <color_fragment>'
      )
      .replace(
        '#include <dithering_fragment>',
        `vec2 cuv = vec2(vWorld.x / ${bounds.toFixed(3)} + 0.5, -vWorld.z / ${bounds.toFixed(3)} + 0.5);
         float c = texture2D(caustics, cuv).r;
         gl_FragColor.rgb += diffuseColor.rgb * mix(vec3(0.16, 0.14, 0.11), vec3(0.02, 0.13, 0.16), causticStrength); // bounced light, tinted by the water above
         gl_FragColor.rgb += vec3(1.0, 0.95, 0.82) * max(c - 0.2, 0.0) * causticStrength * 1.4;
         gl_FragColor.rgb = mix(gl_FragColor.rgb, heatColor(waterF + 60.0 * burnerHeat) * (0.75 + 0.25 * clamp(c, 0.0, 1.0)), thermal);
         #include <dithering_fragment>`
      );
  };
  return material;
}

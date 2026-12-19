import * as THREE from 'three';

// The thermal camera. Every surface knows its temperature; turning the camera
// on swaps its normal color for the color of that temperature. The scale in the
// page's legend uses the same colors.

export const THERMAL = { value: 0 }; // 0 = normal view, 1 = thermal (eased)
export const WATER_F = { value: 212 };
export const FLAME = { time: { value: 0 }, heat: { value: 0.75 }, sputter: { value: 0 } }; // the burner
export const ROOM_F = 70;

export const HEAT_STOPS = ['#1d2496', '#6f27bd', '#cc367f', '#ff8a2b', '#ffe873']; // 40°F to 212°F
const stops = HEAT_STOPS.map((h) => new THREE.Color(h).toArray().map((v) => v.toFixed(4)).join(', '));

export const THERMAL_GLSL = /* glsl */ `
  uniform float thermal;
  uniform float waterF;
  uniform float burnerHeat;
  vec3 heatColor(float f) {
    float t = clamp((f - 40.0) / 172.0, 0.0, 1.0) * 4.0;
    vec3 c = mix(vec3(${stops[0]}), vec3(${stops[1]}), clamp(t, 0.0, 1.0));
    c = mix(c, vec3(${stops[2]}), clamp(t - 1.0, 0.0, 1.0));
    c = mix(c, vec3(${stops[3]}), clamp(t - 2.0, 0.0, 1.0));
    c = mix(c, vec3(${stops[4]}), clamp(t - 3.0, 0.0, 1.0));
    return mix(c, vec3(1.0, 0.97, 0.9), clamp((f - 212.0) / 260.0, 0.0, 1.0)); // off the scale: white hot
  }
`;

export const thermalUniforms = () => ({ thermal: THERMAL, waterF: WATER_F, burnerHeat: FLAME.heat });

let count = 0;
/**
 * Teach a built-in three.js material its temperature. `temperature` is a GLSL
 * expression in °F; it can use tp (position on the object), tw (position in the
 * scene), waterF and burnerHeat. `amount` is how much the thermal color covers.
 */
export function withThermal(material, temperature, { amount = 1, uniforms = {} } = {}) {
  const before = material.onBeforeCompile;
  const id = count++;
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    Object.assign(shader.uniforms, thermalUniforms(), uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 tp;\nvarying vec3 tw;')
      .replace('#include <project_vertex>', '#include <project_vertex>\ntp = position;\ntw = (modelMatrix * vec4(position, 1.0)).xyz;');
    const extra = Object.keys(uniforms).map((k) => `uniform float ${k};`).join('\n');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 tp;\nvarying vec3 tw;\n${extra}\n${THERMAL_GLSL}`)
      .replace(
        '#include <opaque_fragment>',
        `float facing = clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0);
         outgoingLight = mix(outgoingLight, heatColor(${temperature}) * (0.55 + 0.45 * facing), thermal * ${amount.toFixed(2)});
         #include <opaque_fragment>`
      );
  };
  // three.js reuses compiled shaders by the text of onBeforeCompile, which is the
  // same for every material made here, so give each one its own key
  material.customProgramCacheKey = () => `thermal-${id}`;
  return material;
}

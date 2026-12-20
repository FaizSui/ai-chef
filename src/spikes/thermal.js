import * as THREE from 'three';

// The cut face and legend share one linear-light ramp. Keep surrounding
// surfaces in a lower range so the egg stays readable against boiling water.

export const THERMAL = { value: 0 }; // 0 = normal view, 1 = thermal (eased)
export const WATER_F = { value: 212 };
export const FLAME = { time: { value: 0 }, heat: { value: 0.75 }, sputter: { value: 0 } }; // the burner
export const ROOM_F = 70;

export const HEAT_STOPS = ['#204982', '#138bab', '#ed7850', '#ffb342', '#fff2be']; // 40°F to 212°F
const stops = HEAT_STOPS.map((h) => new THREE.Color(h).toArray().map((v) => v.toFixed(4)).join(', '));

export const EGG_HEAT_GLSL = /* glsl */ `
  vec3 eggHeat(float f) {
    float t = clamp((f - 40.0) / 172.0, 0.0, 1.0) * 4.0;
    vec3 c = mix(vec3(${stops[0]}), vec3(${stops[1]}), clamp(t, 0.0, 1.0));
    c = mix(c, vec3(${stops[2]}), clamp(t - 1.0, 0.0, 1.0));
    c = mix(c, vec3(${stops[3]}), clamp(t - 2.0, 0.0, 1.0));
    c = mix(c, vec3(${stops[4]}), clamp(t - 3.0, 0.0, 1.0));
    return c;
  }
`;

export const THERMAL_GLSL = /* glsl */ `
  uniform float thermal;
  uniform float waterF;
  uniform float burnerHeat;
  ${EGG_HEAT_GLSL}
  vec3 heatColor(float f) {
    float level = clamp((f - 40.0) / 260.0, 0.0, 1.0);
    vec3 slate = mix(vec3(0.009, 0.036, 0.048), vec3(0.044, 0.158, 0.18), level);
    return slate + eggHeat(f) * (0.025 + 0.065 * level);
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
         outgoingLight = mix(outgoingLight, heatColor(${temperature}) * (0.36 + 0.64 * facing), thermal * ${amount.toFixed(2)});
         #include <opaque_fragment>`
      );
  };
  // three.js reuses compiled shaders by the text of onBeforeCompile, which is the
  // same for every material made here, so give each one its own key
  material.customProgramCacheKey = () => `thermal-${id}`;
  return material;
}

import * as THREE from 'three';
import { Effect, EffectAttribute, BlendFunction } from 'postprocessing';
import { wrapEffect } from '@react-three/postprocessing';

// One description of the window and the sun, shared by everything the light
// touches: the real shadow-casting light, the visible shafts, the steam, the dust.

export const WALL_Z = -2.9;
export const WINDOW = { x0: -3.52, x1: -0.22, y0: 0.88, y1: 4.4 };
WINDOW.xm = (WINDOW.x0 + WINDOW.x1) / 2;
WINDOW.ym = 2.64;
export const SUN_TRAVEL = new THREE.Vector3(1.18, -2.0, 2.6).normalize(); // the way the light moves
export const SUN_COLOR = new THREE.Color('#ffd09a');

const f = (n) => n.toFixed(4);
const v3 = (v) => `vec3(${f(v.x)}, ${f(v.y)}, ${f(v.z)})`;

/** GLSL: how much window light reaches a point in the room (0 to 1), with soft pane edges. */
export const SUNBEAM = /* glsl */ `
  const vec3 SUN_TRAVEL = ${v3(SUN_TRAVEL)};
  const vec3 SUN_COLOR = vec3(${f(SUN_COLOR.r)}, ${f(SUN_COLOR.g)}, ${f(SUN_COLOR.b)});
  float sunbeam(vec3 p) {
    float t = (p.z - (${f(WALL_Z)})) / SUN_TRAVEL.z;
    if (t < 0.0) return 0.0;
    vec3 q = p - SUN_TRAVEL * t; // where this ray came through the wall
    float s = 0.04 + 0.04 * t;   // edges blur with distance from the window
    float a = smoothstep(${f(WINDOW.x0)} - s, ${f(WINDOW.x0)} + s, q.x) * (1.0 - smoothstep(${f(WINDOW.x1)} - s, ${f(WINDOW.x1)} + s, q.x));
    a *= smoothstep(${f(WINDOW.y0)} - s, ${f(WINDOW.y0)} + s, q.y) * (1.0 - smoothstep(${f(WINDOW.y1)} - s, ${f(WINDOW.y1)} + s, q.y));
    a *= 1.0 - 0.8 * (1.0 - smoothstep(0.04, 0.06 + s, abs(q.x - ${f(WINDOW.xm)})));
    a *= 1.0 - 0.8 * (1.0 - smoothstep(0.04, 0.06 + s, abs(q.y - ${f(WINDOW.ym)})));
    return a;
  }
  // light scatters mostly forward, so haze glows when you look toward the window
  float forwardScatter(vec3 viewRay) {
    float c = dot(SUN_TRAVEL, -viewRay);
    const float g = 0.55;
    return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
  }
`;

const shaftsFragment = /* glsl */ `
  uniform mat4 invViewProj;
  uniform vec3 camPos;
  uniform float strength;
  uniform float time;
  ${SUNBEAM}
  float sHash(vec3 p) { return fract(sin(dot(p, vec3(17.1, 113.7, 41.3))) * 43758.5453); }
  float sNoise(vec3 p) {
    vec3 i = floor(p), k = fract(p);
    vec3 u = k * k * (3.0 - 2.0 * k);
    return mix(mix(mix(sHash(i), sHash(i + vec3(1,0,0)), u.x), mix(sHash(i + vec3(0,1,0)), sHash(i + vec3(1,1,0)), u.x), u.y),
               mix(mix(sHash(i + vec3(0,0,1)), sHash(i + vec3(1,0,1)), u.x), mix(sHash(i + vec3(0,1,1)), sHash(i + vec3(1,1,1)), u.x), u.y), u.z);
  }
  void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
    vec4 w = invViewProj * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
    vec3 end = w.xyz / w.w;
    vec3 ray = end - camPos;
    float dist = length(ray);
    ray /= dist;
    // stay inside the room: from just in front of the counter to the wall
    float near = max(0.0, (2.6 - camPos.z) / ray.z);
    float far = min(dist, (${f(WALL_Z)} - camPos.z) / ray.z);
    float sum = 0.0;
    if (far > near) {
      const int STEPS = 22;
      float stepLen = (far - near) / float(STEPS);
      float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      for (int i = 0; i < STEPS; i++) {
        vec3 p = camPos + ray * (near + (float(i) + jitter) * stepLen);
        float haze = 0.55 + 0.9 * sNoise(p * 1.1 + vec3(time * 0.05, -time * 0.03, 0.0));
        // leaves outside break the light into streaks that run along the beam
        vec3 q = p - SUN_TRAVEL * ((p.z - (${f(WALL_Z)})) / SUN_TRAVEL.z);
        float streak = 0.08 + 2.0 * smoothstep(0.42, 0.66, sNoise(vec3(q.xy * 2.6, time * 0.06)));
        sum += sunbeam(p) * haze * streak * stepLen;
      }
    }
    outputColor = vec4(inputColor.rgb + SUN_COLOR * sum * forwardScatter(ray) * strength, inputColor.a);
  }
`;

/** Visible light shafts: adds up the sunlit haze along every pixel's line of sight. */
class LightShaftsEffect extends Effect {
  constructor({ strength = 0.03 } = {}) {
    super('LightShafts', shaftsFragment, {
      attributes: EffectAttribute.DEPTH,
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([
        ['invViewProj', new THREE.Uniform(new THREE.Matrix4())],
        ['camPos', new THREE.Uniform(new THREE.Vector3())],
        ['strength', new THREE.Uniform(strength)],
        ['time', new THREE.Uniform(0)],
      ]),
    });
  }
  set mainCamera(camera) {
    this.camera = camera;
  }
  update(_renderer, _buffer, dt) {
    if (!this.camera) return;
    this.uniforms.get('invViewProj').value.multiplyMatrices(this.camera.matrixWorld, this.camera.projectionMatrixInverse);
    this.uniforms.get('camPos').value.setFromMatrixPosition(this.camera.matrixWorld);
    this.uniforms.get('time').value += dt || 0;
  }
}
export const LightShafts = wrapEffect(LightShaftsEffect);

/** Film-style color: cool the shadows, warm the highlights, add a little contrast. */
class FilmGradeEffect extends Effect {
  constructor() {
    super(
      'FilmGrade',
      /* glsl */ `
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = clamp(inputColor.rgb, 0.0, 1.0);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(c, c * vec3(0.86, 1.0, 1.1), (1.0 - smoothstep(0.0, 0.35, l)) * 0.55);
        c = mix(c, c * vec3(1.06, 1.01, 0.9), smoothstep(0.35, 0.9, l) * 0.6);
        c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.08);
        outputColor = vec4(c, inputColor.a);
      }`,
      { blendFunction: BlendFunction.NORMAL }
    );
  }
}
export const FilmGrade = wrapEffect(FilmGradeEffect);

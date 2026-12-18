import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { THERMAL } from './thermal.js';
import * as THREE from 'three';
import { Effect, BlendFunction } from 'postprocessing';
import { Environment, Lightformer } from '@react-three/drei';
import { wrapEffect } from '@react-three/postprocessing';

// Everything needed to put a 3D object directly on a web page: the canvas is
// see-through, the page is the background, and the object's shadow falls on it.

const SUN_FROM = new THREE.Vector3(-3.4, 5.4, -4.6); // behind and to the left, so steam glows

/**
 * Last step of rendering: film-style color plus correct transparency.
 * Tone curves only work on the true color, but a see-through canvas stores
 * color already multiplied by its opacity. So: divide it out, grade, then
 * multiply back in the brightness scale the browser uses to blend with the page.
 */
class PageCompositeEffect extends Effect {
  constructor({ exposure = 1.1 } = {}) {
    super(
      'PageComposite',
      /* glsl */ `
      uniform float exposure;
      uniform float thermal;
      vec3 filmCurve(vec3 c) { // ACES fit by Stephen Hill, the one three.js uses
        c *= exposure / 0.6;
        c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
        c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
        c = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c;
        return clamp(c, 0.0, 1.0);
      }
      vec3 toScreen(vec3 c) { return mix(c * 12.92, pow(c, vec3(1.0 / 2.4)) * 1.055 - 0.055, step(0.0031308, c)); }
      vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = max(inputColor.rgb, 0.0);
        // Opacity before bloom widened it. Pure glow has color but no opacity, so
        // it gets just enough to show over the page.
        float a = clamp(texture2D(inputBuffer, uv).a, 0.0, 1.0);
        a = max(a, clamp(max(c.r, max(c.g, c.b)) * 0.8, 0.0, 1.0));
        if (a < 0.002) { outputColor = vec4(0.0); return; }
        vec3 raw = clamp(c / a, 0.0, 1.0);
        c = filmCurve(c / a);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(c, c * vec3(1.05, 1.01, 0.93), smoothstep(0.35, 0.9, l) * 0.6); // warm highlights
        c = clamp(mix(vec3(l), c, 1.08), 0.0, 1.0);
        // The thermal camera skips the film look so its colors match the scale exactly,
        // and gets a sensor's faint lines and grain instead.
        float line = 0.965 + 0.035 * sin(gl_FragCoord.y * 2.1);
        float grain = fract(sin(dot(floor(gl_FragCoord.xy / 2.0) + floor(time * 24.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        c = mix(c, clamp(raw * line * (1.0 + grain * 0.07), 0.0, 1.0), thermal);
        outputColor = vec4(toLinear(toScreen(c) * a), a);
      }`,
      { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['exposure', new THREE.Uniform(exposure)], ['thermal', THERMAL]]) }
    );
  }
}
export const PageComposite = wrapEffect(PageCompositeEffect);

/** Product-shot lighting made only of light panels, so there's nothing to download. */
export function StudioLights() {
  return (
    <>
      <Environment resolution={256}>
        <color attach="background" args={['#1d3a40']} />
        {/* a four-pane window, low and to the left: the classic cartoon highlight on a round belly */}
        {[-1, 1].map((i) =>
          [-1, 1].map((j) => (
            <Lightformer key={`${i}${j}`} form="rect" intensity={8} color="#ffe6c4" position={[-4.4 + i * 0.6, -0.5 + j * 0.95, 3.4 + i * 0.75]} scale={[1.55, 1.6, 1]} target={[0, 0, 0]} />
          ))
        )}
        <Lightformer form="rect" intensity={3} color="#ffe0b5" position={[-1, 3.4, -5]} scale={[6, 2.6, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.6} color="#a8dcff" position={[6, 2, 0.5]} scale={[4, 5, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.6} position={[0, 7, 0]} scale={[7, 7, 1]} target={[0, 0, 0]} />
      </Environment>
      <directionalLight
        position={SUN_FROM.toArray()}
        color="#ffd3a0"
        intensity={4}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-radius={9}
        shadow-camera-left={-3.4}
        shadow-camera-right={3.4}
        shadow-camera-top={3.4}
        shadow-camera-bottom={-3.4}
        shadow-camera-near={1}
        shadow-camera-far={16}
      />
      <directionalLight position={[-3, 4.5, 5]} color="#fff0df" intensity={0.85} />
      <directionalLight position={[5, 3, 1]} color="#8cc6ff" intensity={0.9} />
      <hemisphereLight args={['#d6ecff', '#7a4a34', 0.28]} />
    </>
  );
}

/** Invisible ground: shows only the shadow, so the object rests on the page itself. */
export function PageShadow({ radius = 1.6, color = '#032026' }) {
  const contact = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { tint: { value: new THREE.Color(color) }, fade: { value: 1 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 tint; uniform float fade; varying vec2 vUv;
          void main(){
            float r = length(vUv - 0.5) * 2.0;
            gl_FragColor = vec4(tint, fade * 0.62 * pow(1.0 - smoothstep(0.35, 1.0, r), 1.6));
          }`,
      }),
    [color]
  );
  // a thermal camera can't see shadows
  const cast = useMemo(() => new THREE.ShadowMaterial({ color, opacity: 0.36 }), [color]);
  useFrame(() => {
    cast.opacity = 0.36 * (1 - THERMAL.value);
    contact.uniforms.fade.value = 1 - THERMAL.value;
  });
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} receiveShadow material={cast}>
        <planeGeometry args={[24, 24]} />
      </mesh>
      <mesh position={[0, 0.004, 0]} rotation-x={-Math.PI / 2} material={contact} renderOrder={1}>
        <planeGeometry args={[radius * 2, radius * 2]} />
      </mesh>
    </>
  );
}

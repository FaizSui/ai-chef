import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { createWaterSim, createCaustics, makeWaterMaterial, makeFloorMaterial } from './water.js';
import { BOUNDS, FLOOR_Y, POT_H, POT_Y, R_IN, SURFACE_Y, createGame } from './dims.js';
import { Eggs, EGG_COUNT, HEAT_STOPS } from './Eggs.jsx';
import { CUT, GlassPot, useViews } from './GlassPot.jsx';
import { PageComposite, PageShadow, StudioLights } from './pageStage.jsx';
import { formatClock } from '../data/eggheat.js';

// Quality spike: a pot of boiling water with eggs, on a gas burner.
// Art direction: stylized realistic, like a Pixar film or a Fortnite trailer.
// Real lighting and materials, chunky exaggerated shapes, saturated warm/cool
// color, juicy motion. Rendering: height-field water, refraction, caustics.
// The pot sits directly on the web page: the canvas is see-through, and the
// headline behind it is ordinary page text.

// Caustics use a steeper light than the scene's key light, so the pattern lands
// on the part of the pot floor you can see.
const CAUSTIC_LIGHT = new THREE.Vector3(0.2, -1, 0.25).normalize();
// The burner's state, shared by everything the flames light up.
const FLAME = { time: { value: 0 }, heat: { value: 0.75 } };

// Soft, chunky speckles in the cream enamel. A pattern under the water is what
// makes the water's bending of light visible.
const SPECKLE = /* glsl */ `
  float speckHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float speckle(vec2 p) {
    vec2 g = floor(p);
    float best = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = g + vec2(x, y);
      vec2 o = vec2(speckHash(c), speckHash(c + 7.1));
      float r = 0.1 + 0.2 * speckHash(c + 3.3);
      float on = step(0.6, speckHash(c + 11.7));
      best = max(best, on * (1.0 - smoothstep(r * 0.6, r, length(p - c - o))));
    }
    return best;
  }
`;
// Value noise, used for small variations in shine so surfaces don't look like plastic.
const NOISE = /* glsl */ `
  float nHash(vec3 p) { return fract(sin(dot(p, vec3(17.1, 113.7, 41.3))) * 43758.5453); }
  float vnoise3(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(nHash(i), nHash(i + vec3(1, 0, 0)), u.x), mix(nHash(i + vec3(0, 1, 0)), nHash(i + vec3(1, 1, 0)), u.x), u.y),
               mix(mix(nHash(i + vec3(0, 0, 1)), nHash(i + vec3(1, 0, 1)), u.x), mix(nHash(i + vec3(0, 1, 1)), nHash(i + vec3(1, 1, 1)), u.x), u.y), u.z);
  }
`;
// Enamel speckles at two sizes, so they read as real speckles rather than polka dots.
const ENAMEL_SPECK = SPECKLE + /* glsl */ `
  float enamelSpeck(vec2 p) { return max(speckle(p * 2.6) * 0.75, speckle(p * 0.8 + 17.0) * step(0.5, fract(sin(dot(floor(p * 0.8 + 17.0), vec2(3.1, 7.7))) * 91.3))); }
  vec3 enamelColor(vec3 base, vec2 p) { return mix(base, vec3(0.22, 0.24, 0.3), enamelSpeck(p) * 0.75); }
`;
const ENAMEL = 'vec3(0.97, 0.93, 0.85)';
const POT_RED = '#c8281e';
// the same red in the linear color space shaders work in, so the body matches the rim and handles
const RED_LINEAR = new THREE.Color(POT_RED).toArray().map((v) => v.toFixed(4)).join(', ');

// URL options for testing:
//   ?quality=high|medium|low   force a quality level (otherwise it adapts to the device)
//   ?heat=0.3                  starting heat
//   ?capture=12                capture mode: step the scene frame by frame and show a strip of
//                              12 frames, plus the measured render cost per frame
//   &every=4                   simulation frames between captured frames (60 per second)
//   &warmup=240                frames to run before capturing; &ramp=1 sweeps the heat 0 → 1
//   ?look=1&eggs=2&cook=240    start inside the glass pot with 2 eggs that have cooked 240 seconds
//   ?above=1                   start looking down into the pot
//   &timed=60                  frames to time, and to check for rendering failures
//   ?still=1                   run the warm-up, then freeze, to see one frame on the real page
const params = new URLSearchParams(window.location.search);
const STILL = params.get('still') === '1';
const CAPTURE = STILL ? 1 : Number(params.get('capture')) || 0;
const QUALITY_LEVELS = ['low', 'medium', 'high'];
const FORCED_QUALITY = QUALITY_LEVELS.includes(params.get('quality')) ? params.get('quality') : null;
// ?off=bloom,shadow,water leaves pieces out, to measure what each one costs
const OFF = new Set((params.get('off') || '').split(','));
const START = { eggs: Math.min(3, Number(params.get('eggs')) || 0), cook: Number(params.get('cook')) || 0 };
const DPR = { low: 1, medium: 1.25, high: 2 };

const NOTES = {
  start: { title: 'Firm white, runny yolk', text: 'That’s the goal. Drag an egg into the water to start.' },
  cooking: { title: 'It’s cooking', text: 'Drag it out when you think it’s ready. Look inside to watch the heat move in.' },
};
const RESULTS = {
  'runny-white': { title: 'Too soon', text: 'The white next to the yolk never got hot enough to set. Leave the next one in longer.' },
  jammy: { title: 'You got it', text: 'The white is firm, but the heat hadn’t reached the middle of the yolk yet, so it’s still runny.' },
  fudgy: { title: 'So close', text: 'The yolk is thick all the way through. Take the next one out about a minute sooner.' },
  hard: { title: 'Hard-boiled', text: 'The heat made it all the way to the middle, so the whole yolk is firm. Try for a runny one.' },
  green: { title: 'Overcooked', text: 'Iron from the yolk and sulfur from the white made that green ring. It’s safe to eat, just not pretty.' },
};

export default function PotSpike() {
  const [heat, setHeat] = useState(() => Math.min(1, Math.max(0, Number(params.get('heat') ?? 0.75))));
  const [quality, setQuality] = useState(FORCED_QUALITY ?? 'high');
  const [sheet, setSheet] = useState(null);
  const [ready, setReady] = useState(false);
  const heatRef = useRef(heat);
  heatRef.current = heat;
  const fpsRef = useRef(null);
  const tags = useRef([]);
  const waterRef = useRef(null);
  const game = useMemo(() => {
    const g = createGame();
    if (params.get('look') === '1') g.look = g.lookTarget = 1;
    if (params.get('above') === '1') g.above = g.aboveTarget = 1;
    return g;
  }, []);
  const [inside, setInside] = useState(game.lookTarget === 1);
  const [above, setAbove] = useState(game.aboveTarget === 1);
  const [inWater, setInWater] = useState(START.eggs);
  const [note, setNote] = useState(START.eggs ? NOTES.cooking : NOTES.start);

  const onEgg = (e) => {
    if (e.kind === 'count') setInWater(e.count);
    if (e.kind === 'in') setNote(NOTES.cooking);
    if (e.kind === 'result') setNote({ ...RESULTS[e.result], time: formatClock(e.time) });
  };
  const toggleInside = () => {
    game.lookTarget = inside ? 0 : 1;
    setInside(!inside);
  };
  const toggleAbove = () => {
    game.aboveTarget = above ? 0 : 1;
    setAbove(!above);
  };

  const level = heat < 0.06 ? 'Off' : heat < 0.45 ? 'Gentle simmer' : heat < 0.8 ? 'Boiling' : 'Rolling boil';

  return (
    <main className={`sim-page ${ready ? 'is-ready' : ''}`}>
      <a className="sim-home" href="./">
        AI Chef
      </a>
      <h1 className="sim-title">Perfect boiled eggs</h1>

      <div className="sim-canvas">
        <Canvas
          shadows={OFF.has('shadow') ? false : 'percentage'}
          dpr={CAPTURE ? 1 : Math.min(DPR[quality], window.devicePixelRatio || 1)}
          frameloop={CAPTURE ? 'never' : 'always'}
          camera={{ position: [0, 4, 6], fov: 34, near: 0.5, far: 30 }}
          style={{ touchAction: 'none' }}
          gl={{ antialias: false, alpha: true, preserveDrawingBuffer: !!CAPTURE }}
        >
          {!FORCED_QUALITY && !CAPTURE && <QualityGovernor quality={quality} setQuality={setQuality} />}
          <Suspense fallback={null}>
            <Scene heatRef={heatRef} game={game} tags={tags} onEgg={onEgg} waterRef={waterRef} />
            <CameraRig game={game} onReady={() => setReady(true)} />
            {CAPTURE ? <CaptureDirector heatRef={heatRef} onDone={setSheet} /> : <FpsMeter target={fpsRef} quality={quality} />}
          </Suspense>
          <Post quality={quality} />
        </Canvas>
      </div>

      <div className="sim-tags" aria-hidden="true">
        {Array.from({ length: EGG_COUNT }, (_, i) => (
          <p key={i} ref={(el) => (tags.current[i] = el)}>
            <b />
            <span />
          </p>
        ))}
      </div>

      <section className="sim-note" aria-live="polite">
        <h2>{note.title}</h2>
        {note.time && <p className="sim-note-time">{note.time} in the water</p>}
        <p>{note.text}</p>
      </section>

      <div className="sim-controls">
        {inWater > 0 ? (
          <button type="button" className="sim-button" onClick={() => game.lift()}>
            Take an egg out
          </button>
        ) : (
          <button type="button" className="sim-button" onClick={() => game.toss()}>
            Drop an egg in
          </button>
        )}
        <div className="sim-heat">
          <label htmlFor="heat">{level}</label>
          <output htmlFor="heat" ref={waterRef} />
          <input id="heat" type="range" min="0" max="1" step="0.01" value={heat} aria-label="Heat" aria-valuetext={level} onChange={(e) => setHeat(+e.target.value)} />
        </div>
        <button type="button" className="sim-button" aria-pressed={inside} onClick={toggleInside}>
          {inside ? 'Close it up' : 'Look inside'}
        </button>
        <button type="button" className="sim-button" aria-pressed={above} onClick={toggleAbove}>
          {above ? 'From the side' : 'From above'}
        </button>
        {inside && (
          <p className="sim-scale" style={{ '--ramp': `linear-gradient(90deg, ${HEAT_STOPS.join(', ')})` }}>
            <span>40°F</span>
            <i />
            <span>212°F</span>
          </p>
        )}
      </div>
      <p className="spike-fps" ref={fpsRef} aria-hidden="true" />
      {sheet && !STILL && (
        <div className="spike-sheet">
          <p>{sheet.note}</p>
          <img src={sheet.url} alt="Captured frames" />
        </div>
      )}
    </main>
  );
}

// Edges are smoothed by multisampling, which also keeps them clean against the
// page. Slower devices lose that first, then the glow.
function Post({ quality }) {
  return (
    <EffectComposer key={quality === 'low' ? 'plain' : 'smooth'} multisampling={quality === 'low' ? 0 : 4}>
      {quality !== 'low' && !OFF.has('bloom') && <Bloom mipmapBlur luminanceThreshold={1.1} luminanceSmoothing={0.4} intensity={0.5} radius={0.65} />}
      <PageComposite exposure={1.1} />
    </EffectComposer>
  );
}

// A framed shot that breathes a little and leans toward the pointer. Pulls back
// on tall screens so the pot still fits.
const CAM = { x: 0, y: 4.15, z: 6.1, tx: 0, ty: 1.0, tz: 0 };
function CameraRig({ game, onReady }) {
  const lean = useRef({ x: 0, y: 0, start: null });
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  useFrame(({ camera, clock, pointer, size }, dt) => {
    const l = lean.current;
    if (l.start === null) {
      l.start = clock.elapsedTime;
      onReady();
    }
    const t = clock.elapsedTime - l.start;
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 2.5);
    if (!CAPTURE && !still) {
      l.x += (pointer.x - l.x) * k;
      l.y += (pointer.y - l.y) * k;
    }
    const intro = still ? 0 : Math.pow(1 - Math.min(1, t / 2.6), 3); // opening push-in
    const sway = still ? 0 : 1;
    const yaw = l.x * 0.3 + Math.sin(t * 0.31) * 0.025 * sway - intro * 0.35;
    const pitch = -l.y * 0.09 + Math.sin(t * 0.23 + 1) * 0.01 * sway + intro * 0.12;
    const back = Math.max(1, Math.min(1.68, 1.0 / (size.width / size.height))) * (1 + intro * 0.35);
    const dx = CAM.x - CAM.tx;
    const dy = CAM.y - CAM.ty;
    const dz = CAM.z - CAM.tz;
    // looking inside drops the view low enough to see through the side of the glass
    const above = THREE.MathUtils.smoothstep(game.above, 0, 1);
    const look = THREE.MathUtils.smoothstep(game.look, 0, 1) * (1 - above);
    const tall = size.width / size.height < 1.1;
    const r = Math.hypot(dx, dy, dz) * back * (1 + (tall ? 0.04 : 0.16) * above);
    const side = Math.asin(dy / Math.hypot(dx, dy, dz)) * (1 - 0.6 * look);
    const elevation = THREE.MathUtils.lerp(side, 1.24, above) + pitch; // 1.24 rad is about 71°
    const ty = (tall ? 0.62 : CAM.ty) - 0.06 * look;
    const tz = CAM.tz + (tall ? -0.02 : -0.2) * above; // keeps the pot clear of the headline
    camera.position.set(CAM.tx + Math.sin(yaw) * Math.cos(elevation) * r, ty + Math.sin(elevation) * r, tz + Math.cos(yaw) * Math.cos(elevation) * r);
    camera.lookAt(CAM.tx, ty, tz);
  });
  return null;
}

// Picks the quality level from how long frames actually take. It uses the median
// of many frames and skips long pauses, so switching tabs or one hiccup can't
// lower the quality. It only steps down when the page is slow for a while, and
// gives a higher level one more chance later.
const WINDOW = 90; // frames per decision
const TOO_SLOW = 1 / 42; // seconds per frame
function QualityGovernor({ quality, setQuality }) {
  const s = useRef({ times: [], slow: 0, good: 0, retried: false, skip: 60 });
  useFrame((_, dt) => {
    const g = s.current;
    if (dt > 0.25 || document.hidden) {
      g.times.length = 0; // came back from a pause: start over, and let things settle
      g.skip = 30;
      return;
    }
    if (g.skip > 0) return void g.skip--;
    g.times.push(dt);
    if (g.times.length < WINDOW) return;
    const median = g.times.sort((a, b) => a - b)[WINDOW >> 1];
    g.times.length = 0;
    const level = QUALITY_LEVELS.indexOf(quality);
    if (median > TOO_SLOW) {
      g.good = 0;
      if (++g.slow >= 2 && level > 0) {
        g.slow = 0;
        g.skip = 60;
        setQuality(QUALITY_LEVELS[level - 1]);
      }
    } else {
      g.slow = 0;
      if (++g.good >= 8 && level < 2 && !g.retried) {
        g.retried = true;
        g.good = 0;
        g.skip = 60;
        setQuality(QUALITY_LEVELS[level + 1]);
      }
    }
  });
  return null;
}

function FpsMeter({ target, quality }) {
  const frames = useRef(0);
  const since = useRef(performance.now());
  useFrame(() => {
    frames.current++;
    const now = performance.now();
    if (now - since.current >= 1000 && target.current) {
      const fps = Math.round((frames.current * 1000) / (now - since.current));
      target.current.textContent = `${fps} fps · ${quality} quality`;
      frames.current = 0;
      since.current = now;
    }
  });
  return null;
}

// Capture mode: run the scene on a fixed clock, grab frames, and lay them out
// as one image, so motion can be reviewed even where the screen can't animate.
function CaptureDirector({ heatRef, onDone }) {
  const { advance, gl, size } = useThree();
  useEffect(() => {
    let cancelled = false;
    const frames = CAPTURE;
    const every = Number(params.get('every')) || 4;
    const warmup = Number(params.get('warmup') ?? 240);
    const ramp = params.get('ramp') === '1';
    const dt = 1 / 60;
    const yieldToBrowser = () => new Promise((r) => setTimeout(r, 0));
    (async () => {
      let t = 0;
      for (let i = 0; i < warmup; i++) {
        advance((t += dt));
        if (i % 20 === 0) await yieldToBrowser();
      }
      const shots = [];
      const times = [];
      const ctx3d = gl.getContext();
      const pixel = new Uint8Array(4);
      let blackFrames = 0;
      const timedFrame = () => {
        const start = performance.now();
        advance((t += dt));
        // Reading a pixel waits for the GPU to finish. This one is in the middle of the
        // pot: solid black there means a broken (infinite) value got spread by the glow.
        ctx3d.readPixels(ctx3d.drawingBufferWidth >> 1, Math.round(ctx3d.drawingBufferHeight * 0.36), 1, 1, ctx3d.RGBA, ctx3d.UNSIGNED_BYTE, pixel);
        times.push(performance.now() - start);
        if (pixel[0] + pixel[1] + pixel[2] < 6) blackFrames++;
      };
      // Time 60 frames first: a handful of frames right after loading reads far too slow.
      const timed = Number(params.get('timed')) || 60;
      for (let i = 0; i < timed && !cancelled; i++) timedFrame();
      for (let f = 0; f < frames && !cancelled; f++) {
        if (ramp) heatRef.current = f / Math.max(1, frames - 1);
        for (let s = 0; s < every; s++) timedFrame();
        shots.push({ url: gl.domElement.toDataURL('image/png'), t, heat: heatRef.current });
        await yieldToBrowser();
      }
      if (cancelled) return;
      const cols = Number(params.get('cols')) || 4;
      const cw = Math.min(size.width, Math.round(1600 / cols)); // full size when showing one frame
      const ch = Math.round((cw * size.height) / size.width);
      const rows = Math.ceil(shots.length / cols);
      const canvas = document.createElement('canvas');
      canvas.width = cols * cw;
      canvas.height = rows * ch;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = getComputedStyle(document.querySelector('.sim-page')).backgroundColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < shots.length; i++) {
        const img = new Image();
        img.src = shots[i].url;
        await img.decode();
        const x = (i % cols) * cw;
        const y = Math.floor(i / cols) * ch;
        ctx.drawImage(img, x, y, cw, ch);
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(x, y, 150, 22);
        ctx.fillStyle = '#fff';
        ctx.font = '13px sans-serif';
        ctx.fillText(`${i + 1}  t=${shots[i].t.toFixed(2)}s  heat ${shots[i].heat.toFixed(2)}`, x + 6, y + 15);
      }
      const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
      const ms = median(times);
      const fifth = Math.max(1, Math.floor(times.length / 5));
      const drift = `${median(times.slice(0, fifth)).toFixed(1)} → ${median(times.slice(-fifth)).toFixed(1)}`; // is it slowing down?
      const note = `${shots.length} frames, ${every} sim steps apart · render cost ${ms.toFixed(1)} ms/frame (about ${Math.min(999, Math.round(1000 / ms))} fps on this machine, ${size.width}×${size.height}) · ${blackFrames} of ${times.length} frames black`;
      window.__capture = { note, ms, drift, frames: shots.map((s) => s.url) };
      onDone({ url: canvas.toDataURL('image/jpeg', 0.88), note });
    })();
    return () => {
      cancelled = true;
    };
  }, [advance, gl, size, heatRef, onDone]);
  return null;
}

function Scene({ heatRef, game, tags, onEgg, waterRef }) {
  useViews(game);
  // The water warms and cools toward what the burner can hold, and never goes
  // past 212°F, where it boils. How hard it bubbles follows from both.
  useFrame((_, dt) => {
    const heat = heatRef.current;
    const holds = heat < 0.06 ? 75 : Math.min(212, 145 + heat * 160);
    const rate = holds > game.waterF ? 0.12 + heat * 0.5 : 0.09;
    game.waterF += (holds - game.waterF) * (1 - Math.exp(-rate * Math.min(dt, 0.1)));
    game.boil.current = heat * THREE.MathUtils.smoothstep(game.waterF, 160, 210);
    if (waterRef.current) {
      const text = `${Math.round(game.waterF)}°F`;
      if (waterRef.current.textContent !== text) waterRef.current.textContent = text;
    }
  });
  return (
    <>
      <StudioLights />
      <PageShadow />
      <Burner heatRef={heatRef} />
      <Eggs game={game} tags={tags} onEgg={onEgg} start={START} />
      <group position={[0, POT_Y, 0]}>
        <Pot />
        <GlassPot game={game} />
        <Boil heatRef={game.boil} game={game} />
        <SteamPuffs heatRef={game.boil} game={game} />
      </group>
    </>
  );
}

// --- cast-iron gas burner with a ring of stylized blue flames ---
function Burner({ heatRef }) {
  const flameMat = useMemo(() => makeFlameMaterial(), []);
  const glowMat = useMemo(() => makeGlowMaterial(flameMat), [flameMat]);
  const count = 26;
  useFrame(({ clock }) => {
    flameMat.uniforms.time.value = clock.elapsedTime;
    flameMat.uniforms.heat.value = THREE.MathUtils.lerp(flameMat.uniforms.heat.value, heatRef.current, 0.08);
  });
  const ironMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: '#141517', roughness: 0.58, metalness: 0.45, envMapIntensity: 0.3 });
    withShineVariation(m, 9, 0.5);
    return m;
  }, []);
  const iron = <primitive object={ironMat} attach="material" />;
  return (
    <group>
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.0, 1.06, 0.1, 64]} />
        {iron}
      </mesh>
      <mesh position={[0, 0.1, 0]} rotation-x={Math.PI / 2} castShadow>
        <torusGeometry args={[0.98, 0.035, 12, 96]} />
        {iron}
      </mesh>
      <mesh position={[0, 0.17, 0]} castShadow>
        <cylinderGeometry args={[0.8, 0.84, 0.07, 64]} />
        {iron}
      </mesh>
      <mesh position={[0, 0.102, 0]} rotation-x={-Math.PI / 2} material={glowMat}>
        <planeGeometry args={[3, 3]} />
      </mesh>
      {Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.82, 0.34, Math.sin(a) * 0.82]} rotation-z={Math.cos(a) * -0.35} rotation-x={Math.sin(a) * 0.35} material={flameMat}>
            <coneGeometry args={[0.065, 0.34, 14, 1, true]} />
          </mesh>
        );
      })}
      {/* grate arms the pot rests on, with rounded ends */}
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.95, 0.3, Math.sin(a) * 0.95]} rotation={[0, -a, Math.PI / 2]} castShadow>
            <capsuleGeometry args={[0.055, 0.5, 6, 12]} />
            {iron}
          </mesh>
        );
      })}
    </group>
  );
}

function makeFlameMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: FLAME,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    premultipliedAlpha: true, // adds light without making the page behind it opaque
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float time;
      uniform float heat;
      varying float vY;
      void main() {
        vY = uv.y;
        vec3 p = position;
        float k = smoothstep(-0.17, 0.17, p.y);
        p.y = (p.y + 0.17) * (0.15 + heat * 1.15) - 0.17;
        p.xz *= 1.0 - 0.25 * k;
        float seed = modelMatrix[3].x * 9.0 + modelMatrix[3].z * 7.0;
        p.x += sin(time * 14.0 + seed) * 0.02 * k;
        p.z += cos(time * 12.0 + seed) * 0.02 * k;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float heat;
      varying float vY;
      void main() {
        vec3 core = vec3(0.12, 0.55, 2.4);
        vec3 tip = vec3(0.05, 0.14, 1.3);
        float a = pow(clamp(1.0 - vY, 0.0, 1.0), 1.3) /* clamp: edge smoothing can push vY past 1, and pow of a negative is invalid */ * smoothstep(0.0, 0.06, vY);
        gl_FragColor = vec4(mix(core, tip, vY) * a * heat, 0.0);
      }
    `,
  });
}

// A soft blue pool of light on the burner, painted on (a real light would shine into the pot).
function makeGlowMaterial(flameMat) {
  return new THREE.ShaderMaterial({
    uniforms: { heat: flameMat.uniforms.heat, time: flameMat.uniforms.time },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    premultipliedAlpha: true,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float heat; uniform float time; varying vec2 vUv;
      void main(){
        float r = length(vUv - 0.5) * 2.0;
        float ring = exp(-pow((r - 0.55) / 0.2, 2.0));
        float flicker = 0.9 + 0.1 * sin(time * 17.0);
        gl_FragColor = vec4(vec3(0.3, 0.5, 1.0) * ring * heat * 0.2 * flicker, 0.0);
      }`,
  });
}

// --- the pot: glossy red enamel, cream speckled inside, thick rolled rim, loop handles ---
function Pot() {
  const shell = useMemo(() => {
    const outer = R_IN + 0.09;
    const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(outer - 0.12, 0), new THREE.Vector2(outer - 0.02, 0.05)];
    // a slightly bellied outside, like a cartoon pot
    for (let k = 0; k <= 12; k++) {
      const v = k / 12;
      pts.push(new THREE.Vector2(outer + 0.07 * Math.sin(v * Math.PI), 0.12 + v * (POT_H - 0.2)));
    }
    // over the top (hidden under the rolled rim) and down the inside
    pts.push(new THREE.Vector2(R_IN, POT_H - 0.04), new THREE.Vector2(R_IN, FLOOR_Y + 0.08), new THREE.Vector2(R_IN - 0.08, FLOOR_Y), new THREE.Vector2(0, FLOOR_Y));
    return new THREE.LatheGeometry(pts, 128);
  }, []);
  const red = <meshPhysicalMaterial color={POT_RED} roughness={0.3} clearcoat={1} clearcoatRoughness={0.1} />;
  // enamel pots have a dark rim edge; it frames the water and breaks up the red
  const rim = <meshPhysicalMaterial color="#26262b" roughness={0.38} metalness={0.2} clearcoat={0.6} clearcoatRoughness={0.25} />;
  return (
    <group>
      <mesh geometry={shell} castShadow receiveShadow>
        <PotMaterial />
      </mesh>
      {/* rolled rim */}
      <mesh position={[0, POT_H - 0.03, 0]} rotation-x={Math.PI / 2} castShadow>
        <torusGeometry args={[R_IN + 0.06, 0.075, 20, 128]} />
        {rim}
      </mesh>
      {/* loop handles */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[s * (R_IN + 0.12), POT_H - 0.2, 0]} rotation-z={-s * Math.PI / 2} castShadow>
          <torusGeometry args={[0.2, 0.065, 16, 32, Math.PI]} />
          {red}
        </mesh>
      ))}
    </group>
  );
}

// Red enamel outside, cream speckled enamel inside, chosen by distance from the axis.
function PotMaterial() {
  const material = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.flameHeat = FLAME.heat;
      shader.uniforms.flameTime = FLAME.time;
      shader.uniforms.cut = CUT;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;\nuniform float flameHeat;\nuniform float flameTime;\nuniform float cut;\n' + ENAMEL_SPECK + NOISE)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           if (vLocal.y > cut) discard;
           float rr = length(vLocal.xz);
           bool outside = rr > ${(R_IN + 0.02).toFixed(3)} || vLocal.y < 0.04;
           vec2 sp = vec2(atan(vLocal.z, vLocal.x) * 22.0, vLocal.y * 22.0);
           vec3 inner = enamelColor(${ENAMEL}, sp);
           // water takes out more red the deeper you look through it
           inner *= mix(vec3(1.0), vec3(0.3, 0.66, 0.7), smoothstep(${(SURFACE_Y + 0.01).toFixed(3)}, 0.2, vLocal.y));
           // the flame has scorched the bottom of the pot a little
           vec3 red = vec3(${RED_LINEAR});
           float scorch = smoothstep(0.3, 0.0, vLocal.y) * (0.7 + 0.3 * vnoise3(vLocal * 7.0));
           vec3 outerColor = mix(red, red * vec3(0.32, 0.2, 0.18), scorch * 0.85);
           diffuseColor.rgb = outside ? outerColor : inner;`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           roughnessFactor *= 0.8 + 0.45 * vnoise3(vLocal * 5.0);`
        )
        .replace(
          '#include <opaque_fragment>',
          `// blue firelight washing up the bottom of the pot, flickering
           float lick = vnoise3(vec3(atan(vLocal.z, vLocal.x) * 4.0, flameTime * 5.0, 0.0));
           float wash = smoothstep(0.05 + 0.22 * flameHeat * (0.5 + lick), 0.0, vLocal.y);
           if (outside) outgoingLight += vec3(0.06, 0.24, 1.0) * wash * flameHeat * 0.55;
           else {
             // light bouncing around inside the white enamel, turning aqua with depth under water
             float depth = clamp((${SURFACE_Y.toFixed(3)} - vLocal.y) / 0.74, 0.0, 1.0);
             outgoingLight += diffuseColor.rgb * mix(vec3(0.16, 0.14, 0.11), vec3(0.02, 0.13, 0.16), depth);
           }
           #include <opaque_fragment>`
        );
    };
    return m;
  }, []);
  return <primitive object={material} attach="material" />;
}

// --- boiling: water surface, caustics, bubbles, bloops, foam, splashes, eggs ---
const MAX_BUBBLES = 300;
const MAX_BLOOPS = 60;
const MAX_DROPLETS = 80;
const FOAM = 90;

function Boil({ heatRef, game }) {
  const { gl } = useThree();
  const sim = useMemo(() => createWaterSim(gl), [gl]);
  const caustics = useMemo(() => createCaustics(gl, { bounds: BOUNDS, surfaceY: SURFACE_Y, floorY: FLOOR_Y, light: CAUSTIC_LIGHT }), [gl]);
  const waterMat = useMemo(() => {
    const m = makeWaterMaterial(BOUNDS);
    m.color.set('#f1fbfb'); // almost clear: a strong tint dyed the eggs green
    m.envMapIntensity = 0.3; // the light panels are bright; full strength turns the surface milky
    m.depthWrite = false; // lets the see-through bubbles underneath draw on top
    return m;
  }, []);
  const floorMat = useMemo(
    () => makeFloorMaterial(caustics.texture, BOUNDS, { color: '#ffffff', roughness: 0.35 }, ENAMEL_SPECK, ENAMEL, 22),
    [caustics]
  );
  useEffect(() => () => (sim.dispose(), caustics.dispose()), [sim, caustics]);

  const bubbles = useRef();
  const bloops = useRef();
  const droplets = useRef();
  const foam = useRef();
  const state = useMemo(
    () => ({
      bubbles: Array.from({ length: MAX_BUBBLES }, () => ({ alive: false })),
      bloops: Array.from({ length: MAX_BLOOPS }, () => ({ alive: false })),
      droplets: Array.from({ length: MAX_DROPLETS }, () => ({ alive: false })),
      heat: heatRef.current,
    }),
    [heatRef]
  );
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const toUv = (x, z) => [x / BOUNDS + 0.5, -z / BOUNDS + 0.5];

  const poke = (e) => {
    const local = e.point.clone();
    e.object.parent.worldToLocal(local);
    const [u, v] = toUv(local.x, local.z);
    sim.drop(u, v, 0.03, -0.025);
  };

  const take = (list) => list.find((o) => !o.alive);

  game.sim = sim;
  // An egg going in or coming out: a crown of droplets on top of the waves.
  game.splash = (x, z, strength) => {
    const n = Math.round(6 + 26 * strength);
    for (let i = 0; i < n; i++) {
      const p = take(state.droplets);
      if (!p) break;
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const out = 0.3 + Math.random() * 0.75 * strength;
      Object.assign(p, {
        alive: true,
        x: x + Math.cos(a) * 0.2,
        y: SURFACE_Y,
        z: z + Math.sin(a) * 0.2,
        vx: Math.cos(a) * out,
        vz: Math.sin(a) * out,
        vy: (1.2 + Math.random() * 1.7) * (0.5 + strength * 0.6),
        size: 0.014 + Math.random() * 0.028,
      });
    }
    const [u, v] = toUv(x, z);
    sim.drop(u, v, 0.14, -0.05 * strength);
  };

  useFrame(({ clock }, dt) => {
    dt = Math.min(dt, 1 / 30);
    state.heat = THREE.MathUtils.lerp(state.heat, heatRef.current, 0.04);
    const heat = state.heat;
    const t = clock.elapsedTime;

    // bubbles form on the hot floor; more and bigger as the heat goes up
    const rate = heat * heat * 105;
    let spawn = Math.floor(rate * dt) + (Math.random() < (rate * dt) % 1 ? 1 : 0);
    while (spawn-- > 0) {
      const b = take(state.bubbles);
      if (!b) break;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 0.86;
      Object.assign(b, { alive: true, x: Math.cos(a) * r, z: Math.sin(a) * r, y: FLOOR_Y, size: 0, max: 0.015 + Math.random() * 0.045 * (0.4 + heat), age: 0, v: 0, seed: Math.random() * 10 });
    }
    let n = 0;
    for (const b of state.bubbles) {
      if (!b.alive) continue;
      b.age += dt;
      if (b.age < 0.22) {
        b.size = b.max * (b.age / 0.22);
        b.y = FLOOR_Y + b.size;
      } else {
        b.v = Math.min(1.0, b.v + dt * 3.5);
        b.y += b.v * dt;
        b.x += Math.sin(t * 9 + b.seed) * 0.0018;
      }
      if (b.y > SURFACE_Y - b.size * 0.4) {
        const [u, v] = toUv(b.x, b.z);
        sim.drop(u, v, 0.012 + b.size * 0.5, b.size * (0.22 - 0.1 * heat));
        // a little dome pops up where a big bubble breaks the surface
        if (b.size > 0.025) {
          const d = take(state.bloops);
          if (d) Object.assign(d, { alive: true, x: b.x, z: b.z, age: 0, size: b.size * 2.4 });
        }
        // at a hard boil, droplets jump out
        if (heat > 0.65 && Math.random() < (heat - 0.65) * 1.6) {
          const k = 1 + Math.floor(Math.random() * 2);
          for (let j = 0; j < k; j++) {
            const p = take(state.droplets);
            if (!p) break;
            const a = Math.random() * Math.PI * 2;
            Object.assign(p, { alive: true, x: b.x, y: SURFACE_Y, z: b.z, vx: Math.cos(a) * 0.35, vz: Math.sin(a) * 0.35, vy: 0.9 + Math.random() * 1.1 * heat, size: 0.012 + Math.random() * 0.018 });
          }
        }
        b.alive = false;
        continue;
      }
      tmp.position.set(b.x, b.y, b.z);
      tmp.scale.setScalar(b.size);
      tmp.rotation.set(0, 0, 0);
      tmp.updateMatrix();
      bubbles.current.setMatrixAt(n++, tmp.matrix);
    }
    bubbles.current.count = n;
    bubbles.current.instanceMatrix.needsUpdate = true;

    n = 0;
    for (const d of state.bloops) {
      if (!d.alive) continue;
      d.age += dt;
      const k = d.age / 0.16;
      if (k >= 1) {
        d.alive = false;
        continue;
      }
      tmp.position.set(d.x, SURFACE_Y, d.z);
      tmp.scale.set(d.size * k, d.size * Math.sin(k * Math.PI) * 0.8, d.size * k);
      tmp.updateMatrix();
      bloops.current.setMatrixAt(n++, tmp.matrix);
    }
    bloops.current.count = n;
    bloops.current.instanceMatrix.needsUpdate = true;

    n = 0;
    for (const p of state.droplets) {
      if (!p.alive) continue;
      p.vy -= 6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const r = Math.hypot(p.x, p.z);
      if (r > 0.94) {
        p.x *= 0.94 / r;
        p.z *= 0.94 / r;
        p.vx *= -0.4;
        p.vz *= -0.4;
      }
      if (p.y < SURFACE_Y && p.vy < 0) {
        const [u, v] = toUv(p.x, p.z);
        sim.drop(u, v, 0.02, -p.size * 0.5);
        p.alive = false;
        continue;
      }
      tmp.position.set(p.x, p.y, p.z);
      const stretch = 1 + Math.min(1.2, Math.abs(p.vy) * 0.35);
      tmp.scale.set(p.size, p.size * stretch, p.size);
      tmp.updateMatrix();
      droplets.current.setMatrixAt(n++, tmp.matrix);
    }
    droplets.current.count = n;
    droplets.current.instanceMatrix.needsUpdate = true;

    // foam gathers around the edge at a rolling boil
    const foamAmount = THREE.MathUtils.smoothstep(heat, 0.5, 0.95);
    for (let i = 0; i < FOAM; i++) {
      const a = (i / FOAM) * Math.PI * 2 + Math.sin(i * 12.9) * 0.03;
      const r = 0.94 - (Math.sin(i * 7.7) * 0.5 + 0.5) * 0.06;
      const s = foamAmount * (0.025 + 0.03 * (Math.sin(i * 3.3 + t * 3) * 0.5 + 0.5));
      tmp.position.set(Math.cos(a) * r, SURFACE_Y + Math.sin(t * 6 + i) * 0.006, Math.sin(a) * r);
      tmp.scale.set(s, s * 0.6, s);
      tmp.updateMatrix();
      foam.current.setMatrixAt(i, tmp.matrix);
    }
    foam.current.instanceMatrix.needsUpdate = true;
    foam.current.visible = foamAmount > 0.01;

    // a rolling boil keeps the whole surface moving
    if (Math.random() < heat * heat * 0.6) {
      sim.drop(Math.random(), Math.random(), 0.05, (Math.random() - 0.5) * 0.011 * heat);
    }

    sim.step();
    waterMat.userData.heightmap.value = sim.texture;
    caustics.render(sim.texture);

  });

  return (
    <group>
      <mesh position={[0, FLOOR_Y + 0.0005, 0]} rotation-x={-Math.PI / 2} material={floorMat} receiveShadow>
        <circleGeometry args={[R_IN - 0.06, 96]} />
      </mesh>

      <instancedMesh ref={bubbles} args={[null, null, MAX_BUBBLES]} frustumCulled={false} renderOrder={4}>
        <sphereGeometry args={[1, 16, 12]} />
        <BubbleMaterial />
      </instancedMesh>

      <mesh position={[0, SURFACE_Y, 0]} rotation-x={-Math.PI / 2} material={waterMat} onPointerMove={poke} visible={!OFF.has('water')}>
        <planeGeometry args={[BOUNDS, BOUNDS, 127, 127]} />
      </mesh>

      <instancedMesh ref={bloops} args={[null, null, MAX_BLOOPS]} frustumCulled={false}>
        <sphereGeometry args={[1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial color="#e9fbf8" roughness={0.08} clearcoat={0.6} transparent opacity={0.32} depthWrite={false} />
      </instancedMesh>

      <instancedMesh ref={droplets} args={[null, null, MAX_DROPLETS]} frustumCulled={false} castShadow>
        <sphereGeometry args={[1, 14, 10]} />
        <meshPhysicalMaterial color="#e2fbff" roughness={0.02} clearcoat={1} envMapIntensity={2} />
      </instancedMesh>

      <instancedMesh ref={foam} args={[null, null, FOAM]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 8]} />
        <meshStandardMaterial color="#ffffff" roughness={0.35} />
      </instancedMesh>
    </group>
  );
}

// Air bubbles under water: see-through middle, bright silvery rim, a sharp highlight.
function BubbleMaterial() {
  const m = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
            vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
            vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vec3 n = normalize(vN);
            vec3 v = normalize(vV);
            float f = pow(clamp(1.0 - abs(dot(n, v)), 0.0, 1.0), 1.6); // clamp: rounding can make this negative, which pow can't take
            float spec = pow(max(dot(reflect(-v, n), normalize(vec3(-0.4, 0.9, 0.3))), 0.0), 40.0);
            vec3 c = mix(vec3(0.88, 0.95, 0.98), vec3(0.98), f) + spec * 0.9;
            gl_FragColor = vec4(c, clamp(0.06 + f * 0.6 + spec * 0.6, 0.0, 0.85));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }),
    []
  );
  return <primitive object={m} attach="material" />;
}

// Adds gentle, noisy variation to how shiny a surface is.
function withShineVariation(material, scale, amount) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;\n' + NOISE)
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         roughnessFactor *= ${(1 - amount / 2).toFixed(3)} + ${amount.toFixed(3)} * vnoise3(vObj * ${scale.toFixed(1)});`
      );
  };
}

// --- steam: puffy, lit clouds that billow up and fade, like animated-film steam ---
const MAX_PUFFS = 130;

function SteamPuffs({ heatRef, game }) {
  const mesh = useRef();
  const alpha = useMemo(() => new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS), 1), []);
  const puffs = useMemo(() => Array.from({ length: MAX_PUFFS }, () => ({ alive: false })), []);
  const level = useRef(heatRef.current);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const material = useMemo(() => makePuffMaterial(), []);
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.setAttribute('aAlpha', alpha);
    return g;
  }, [alpha]);

  useFrame(({ clock }, dt) => {
    dt = Math.min(dt, 1 / 30);
    level.current = THREE.MathUtils.lerp(level.current, heatRef.current, 0.03);
    const amount = THREE.MathUtils.smoothstep(level.current, 0.2, 0.9);
    const rate = 10 + amount * 30;
    let spawn = Math.floor(rate * dt) + (Math.random() < (rate * dt) % 1 ? 1 : 0);
    while (spawn-- > 0) {
      const p = puffs.find((o) => !o.alive);
      if (!p) break;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 0.72;
      Object.assign(p, { alive: true, x: Math.cos(a) * r, y: SURFACE_Y - 0.05, z: Math.sin(a) * r, age: 0, life: 2.6 + Math.random() * 1.6, size: 0.5 + Math.random() * 0.3, seed: Math.random() * 10 });
    }
    const t = clock.elapsedTime;
    let n = 0;
    for (const p of puffs) {
      if (!p.alive) continue;
      p.age += dt;
      const k = p.age / p.life;
      if (k >= 1) {
        p.alive = false;
        continue;
      }
      p.y += dt * (0.5 + 0.3 * k);
      // drawn toward the middle as it leaves the pot, then wandering as one plume
      const pull = Math.max(0, 1 - k * 2.2) * 0.45;
      p.x += dt * (-p.x * pull + (Math.sin(t * 0.5 + p.y * 1.7) * 0.22 + 0.06) * Math.min(1, k * 2));
      p.z += dt * (-p.z * pull + Math.cos(t * 0.4 + p.y * 1.3) * 0.1);
      tmp.position.set(p.x, p.y, p.z);
      tmp.scale.set(p.size * (0.8 + k * 1.5), p.size * (0.9 + k * 1.7) * 1.25, 1);
      tmp.updateMatrix();
      mesh.current.setMatrixAt(n, tmp.matrix);
      alpha.array[n] = Math.sin(Math.min(1, k * 5) * Math.PI * 0.5) * Math.pow(1 - k, 1.4) * (0.24 + amount * 0.42) * (1 - 0.68 * game.above); // from above, full steam would hide the water
      n++;
    }
    mesh.current.count = n;
    mesh.current.instanceMatrix.needsUpdate = true;
    alpha.needsUpdate = true;
    material.uniforms.time.value = t;
  });

  return (
    <instancedMesh ref={mesh} args={[geometry, material, MAX_PUFFS]} frustumCulled={false} renderOrder={20} />
  );
}

function makePuffMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aAlpha;
      varying vec2 vUv;
      varying float vAlpha;
      varying float vSeed;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vAlpha = aAlpha;
        vSeed = float(gl_InstanceID) * 1.73;
        vec3 center = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec2 scale = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
        vec3 vRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 vUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 world = center + vRight * position.x * scale.x + vUp * position.y * scale.y;
        vWorld = world;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec2 vUv;
      varying float vAlpha;
      varying float vSeed;
      float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * vnoise(p); p *= 2.1; a *= 0.5; } return v; }
      varying vec3 vWorld;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r2 = dot(p, p);
        if (r2 > 1.0) discard;
        // white on top, cooler underneath, with the light behind it glowing through
        vec3 ray = normalize(vWorld - cameraPosition);
        float through = pow(max(dot(ray, normalize(vec3(-3.4, 5.4, -4.6))), 0.0), 2.0);
        vec3 col = mix(vec3(0.5, 0.66, 0.69), vec3(1.0, 0.97, 0.93), smoothstep(-0.9, 0.8, p.y - p.x * 0.5));
        col += vec3(1.0, 0.72, 0.42) * through * 0.5;
        // Every puff samples the same cloud pattern in room space, so overlapping
        // puffs merge into one curling plume instead of reading as separate balls.
        vec2 q = vWorld.xy * vec2(2.3, 1.15) + vec2(vWorld.z * 0.9, -time * 0.85);
        q += (vec2(fbm(q * 0.9 + 4.0), fbm(q * 0.9 + 11.0 - time * 0.15)) - 0.5) * 1.5;
        float cloud = smoothstep(0.36, 0.72, fbm(q));
        float a = vAlpha * exp(-r2 * 3.2) * (1.0 - smoothstep(0.7, 1.0, r2)) * cloud;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

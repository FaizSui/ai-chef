import '@fontsource/lilita-one';
import '@fontsource-variable/gabarito';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { createWaterSim, createCaustics, makeWaterMaterial, makeFloorMaterial } from './water.js';
import { BOUNDS, FLOOR_Y, POT_H, POT_Y, R_IN, STOVE_H, SURFACE_Y, WATER_Y, createGame } from './dims.js';
import { Eggs, EGG_COUNT } from './Eggs.jsx';
import { Probe } from './Probe.jsx';
import { Monitor } from './Monitor.jsx';
import { COUNT, GOALS, ORDER, STEPS, judgeFor, story } from './guide.js';
import { allGold, flameMedal, MEDALS, sliceMedal, timingMedal } from './medals.js';
import { Medal, MedalPop, MedalTray } from './Medal.jsx';
import { Board, BoilLab } from './Board.jsx';
import { Cutaway, LOOKING } from './Cutaway.jsx';
import { BoilGauge, Director, HalfLabels, LevelGauge, Pointers } from './Director.jsx';
import { freshBoil, SOAKED, steady, stepBoil } from './boil.js';
import { Table } from './Table.jsx';
import { Jug } from './Jug.jsx';
import { Peel } from './Peel.jsx';
import { Stove, Thermometer } from './Stove.jsx';
import { createAudio } from './audio.js';
import { CUT, GlassPot, useViews } from './GlassPot.jsx';
import { FLAME, HEAT_STOPS, THERMAL_GLSL, WATER_F, thermalUniforms, withThermal } from './thermal.js';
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
//   ?step=watch&cook=240       start at a step (see guide.js), with the egg already cooked 240 seconds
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
const FIRST = Math.max(0, STEPS.findIndex((s) => s.id === params.get('step')));
const at = (id) => STEPS.findIndex((s) => s.id === id);
const LATE = FIRST > at('egg'); // testing from a step where the egg is already in
const START = { eggs: LATE ? 1 : 0, cook: Number(params.get('cook')) || 0 };
const DPR = { low: 1, medium: 1.25, high: 2 };

export default function PotSpike() {
  const [heat, setHeat] = useState(() => Number(params.get('heat') ?? (FIRST > at('boil') ? 0.45 : 0)));
  const [quality, setQuality] = useState(FORCED_QUALITY ?? 'high');
  const [sheet, setSheet] = useState(null);
  const [ready, setReady] = useState(false);
  const heatRef = useRef(heat);
  heatRef.current = heat;
  const fpsRef = useRef(null);
  const tags = useRef([]);
  const probe = useRef(null);
  const bigRef = useRef(null);
  const arrow = useRef(null);
  const gauge = useRef(null);
  const levelGauge = useRef(null);
  const halves = useRef(null);
  const cutaway = useRef(null);

  const [index, setIndex] = useState(FIRST);
  const [done, setDone] = useState(false); // this step is finished; the next shot is about to start
  const [moving, setMoving] = useState(false);
  const [leaving, setLeaving] = useState(false); // the words fade out just before the camera goes
  const [goal, setGoal] = useState(GOALS[params.get('goal')] ? params.get('goal') : 'jammy');
  const [records, setRecords] = useState({});
  const [won, setWon] = useState(() => (FIRST > at('boil') ? { flame: { grade: 'silver', note: '2 spills' } } : {})); // medals: { flame: { grade, note }, ... }
  const [popping, setPopping] = useState(null); // the one being shown off
  const award = (id, medal) => {
    setWon((old) => ({ ...old, [id]: medal }));
    // With no travel animation, put the medal in its slot straight away.
    setPopping(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? null : id);
    game.audio.medal(medal.grade);
  };
  const [result, setResult] = useState(null);
  const misses = useRef({}); // how many times in a row each order came out too soon or too long
  const named = useRef(false); // carryover cooking gets its name once
  const [say, setSay] = useState('');
  const [warm, setWarm] = useState(false);
  const [lab, setLab] = useState('heat'); // boiling: heat, boiling, high, same, name, gentle, done (see BoilLab)
  const [thermal, setThermal] = useState(FIRST > at('thermal') && FIRST < at('ice'));
  const [graph, setGraph] = useState(false);
  const [above, setAbove] = useState(params.get('above') === '1');
  const game = useMemo(() => {
    const g = createGame();
    if (thermal) g.look = g.lookTarget = 1;
    if (above) g.above = g.aboveTarget = 1;
    if (LATE) g.focus = 0;
    if (FIRST > at('boil')) g.waterF = 212;
    g.step = STEPS[FIRST].id;
    g.fill = FIRST > at('pour') ? 1 : 0;
    WATER_Y.value = g.fill ? SURFACE_Y : FLOOR_Y + 0.006;
    g.setHeat = setHeat;
    if (FIRST > at('boil')) Object.assign(g.pot, { soak: SOAKED, boiled: true, hold: 1 });
    g.audio = createAudio();
    return g;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [muted, setMuted] = useState(game.audio.muted);
  const step = STEPS[index];

  // browsers only allow sound after a click or key press
  useEffect(() => {
    if (import.meta.env.DEV) window.__game = game; // for testing from the console
    const wake = () => game.audio.start();
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, [game]);

  const showHeat = (on) => {
    game.lookTarget = on ? 1 : 0;
    setThermal(on);
  };
  const goTo = (id) => {
    const next = at(id);
    setDone(false);
    // Already moving on the very first frame, so the next step's words can't flash up early.
    setLeaving(false);
    setMoving(true);
    game.moving = true;
    setIndex(next);
    game.step = id;
    game.heatPointer = null;
    game.autoHeat = false;
    game.autoBoil = false;
    if (id === 'egg') setHeat(0.45); // the gentle boil they just found, so the rest of the cook stays steady
    game.aboveTarget = 0;
    setAbove(false);
    if (id === 'watch' || id === 'lift') showHeat(true);
    if (id === 'ice') setGraph(false);
    if (['ice', 'peel', 'open'].includes(id)) showHeat(false); // back to real color for the reveal
  };
  // Every step change runs in this order: words out, camera move, new words in.
  const travel = (id, onTheWay) => {
    if (leaving) return;
    setLeaving(true);
    setTimeout(() => {
      onTheWay?.();
      goTo(id);
    }, 240); // matches the fade in styles.css
  };
  game.step = step.id;
  game.target = GOALS[goal];
  game.lab = lab;
  game.warm = warm;
  const learning = step.id === 'boil' && LOOKING.includes(lab);

  // The science is done with the flame on High. Bringing it back to a gentle boil
  // is the cooking part, and the part that earns the medal.
  const goLab = (id) => {
    game.highSince = null;
    if (id !== 'gentle') return setLab(id);
    game.pot = { ...freshBoil(), soak: game.pot.soak, boiled: true, fromHigh: true };
    // words out, camera back, new words in
    setLeaving(true);
    setTimeout(() => {
      setLeaving(false);
      setMoving(true);
      game.moving = true;
      setLab(id);
    }, 240);
  };

  // Finishing a step: a beat to enjoy it, then the camera moves on.
  useEffect(() => {
    if (!done || STILL) return undefined;
    game.audio.camera();
    if (step.id === 'pour') award('pour', game.pourResult);
    if (step.id === 'boil') award('flame', flameMedal(game.pot));
    const timer = setTimeout(
      () => {
        let next = STEPS[index + 1];
        if (next.id === 'thermal' && game.replay) next = STEPS[index + 2]; // already learned it last time
        travel(next.id);
      },
      { pour: 1050, lift: 0, open: 0, watch: 1050, ice: 1200, peel: 500, boil: 900 }[step.id] ?? 600
    );
    return () => clearTimeout(timer);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  // Checked every frame from inside the scene.
  const tick = () => {
    game.heat = heatRef.current;
    const line = step.say?.(game, goal) ?? '';
    if (line !== say) setSay(line);
    game.rate = game.moving || done ? 0 : (step.rate?.(game, goal) ?? 0);
    if (step.id === 'lift' && done) game.rate = 0;
    if (step.id === 'boil' && !game.moving) {
      if (lab === 'heat') {
        if (!warm && game.waterF > 135) setWarm(true);
        // a moment to see the first bubbles, then talk about them
        if (game.waterF >= 211.5) game.boilingSince ??= performance.now();
        if (game.boilingSince && performance.now() - game.boilingSince > 2200) {
          setHeat(0.6);
          setLab('boiling');
        }
      }
      // long enough on High to see the number stay where it is
      if (lab === 'high') {
        game.highSince = game.heat >= 0.8 ? (game.highSince ?? performance.now()) : null;
        if (game.highSince && performance.now() - game.highSince > 3200) setLab('same');
      }
    }
    if (!done && !game.moving && step.done?.(game)) setDone(true);
    const el = bigRef.current;
    if (el && (step.big === 'water' || step.big === 'clock')) {
      const text = step.big === 'water' ? `${Math.round(game.waterF)}°F` : formatClock(game.eggs[game.focus]?.time ?? 0);
      if (el.dataset.text !== text) {
        el.dataset.text = text;
        [...el.children].forEach((c, k) => {
          c.textContent = text[k] ?? '';
          c.className = text[k] === ':' ? 'is-colon' : text[k] === '°' ? 'is-degree' : '';
        });
      }
    }
  };

  const onEgg = (e) => {
    if (e.kind !== 'result') return;
    const r = {
      ...judgeFor(goal, e.result),
      kind: GOALS[e.result]?.name ?? (e.result === 'green' ? 'Green ring' : 'Runny white'),
      time: formatClock(e.time),
      lift: Math.round(e.liftF),
      liftF: e.liftF,
      slice: sliceMedal({ bend: e.bend, helped: e.sliceHelped }),
      peak: Math.round(e.peak),
      pos: e.pos,
    };
    if (GOALS[goal].needs) {
      const before = misses.current[goal];
      misses.current[goal] = r.right ? null : { title: r.title, count: before?.title === r.title ? before.count + 1 : 1 };
      r.story = story({ goal, result: e.result, stopped: e.stopped, liftF: e.liftF, peak: e.peak, misses: misses.current[goal]?.count, named: named.current });
      if (r.story.compare) named.current = true;
    }
    game.compare = Boolean(r.story?.compare); // flip one half over to the egg that stopped cooking
    setResult(r);
    // Grade on opening so the first visible verdict already includes Timing.
    const timing = timingMedal({ goal, right: r.right, liftF: r.liftF, ice: e.ice });
    setWon((old) => ({ ...old, timing, slice: r.slice }));
    if (r.right) setRecords((old) => ({ ...old, [goal]: r.time }));
  };

  useEffect(() => {
    if (step.id !== 'result' || !result) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => {
      if (result.right) {
        game.audio.win();
        if (!reduced) game.celebrate(result.pos);
      } else game.audio.miss();
    }, reduced ? 50 : 1150);
    return () => clearTimeout(timer);
  }, [step.id, result, game]);

  // When the shot settles, keyboard players can act without tabbing through the header.
  useEffect(() => {
    if (moving || done || step.id === 'start') return;
    const action = document.querySelector('.board .sim-action:enabled, .sim-thermal.is-spotlit, .sim-goals button');
    if (action && !document.activeElement?.matches('input, .sim-sound:focus-visible')) action.focus({ preventScroll: true });
  }, [step.id, moving, done, lab]);
  // Back to a cold pot, for another try at the flame medal.
  const relight = () => {
    game.audio.press();
    travel('boil', () => {
      game.replay = true;
      setLab('gentle'); // they've done the science part
      setResult(null);
      setWon(({ pour }) => ({ pour }));
      game.reset();
      game.pot = freshBoil();
      game.waterF = 70;
      game.boil.current = 0;
      setHeat(0);
    });
  };
  const again = (kind) => {
    game.audio.press();
    travel('egg', () => {
      setGoal(kind);
      game.replay = true;
      setResult(null);
      setWon(({ pour, flame }) => ({ pour, flame })); // same pot, new egg
      game.reset();
    });
  };

  const level = heat < 0.06 ? 'Off' : heat < 0.43 ? 'Simmer' : heat < 0.8 ? 'Boil' : 'Rolling boil';
  const numbers = step.big === 'water' || step.big === 'clock';
  const playing = step.title;
  const label = typeof step.button === 'function' ? step.button(game) : (step.button ?? '');
  const missed = result && !result.right; // same order again, while it's fresh
  const nextUp = missed ? goal : ORDER.find((id) => !records[id]);

  return (
    <main
      className={`sim-page at-${step.id} ${ready ? 'is-ready' : ''} ${thermal ? 'is-thermal' : ''} ${moving ? 'is-moving' : ''} ${leaving ? 'is-leaving' : ''}`}
      onPointerMove={(e) => {
        game.pointer.x = e.clientX;
        game.pointer.y = e.clientY;
        game.pointer.over = e.target.tagName === 'CANVAS';
      }}
      onPointerLeave={() => (game.pointer.over = false)}
    >
      <h1 className="visually-hidden">Perfect boiled eggs</h1>

      {/* the biggest thing on the page is the number that matters right now */}
      <div className={`sim-big ${step.id === 'start' ? 'is-title' : ''} ${step.big === 'result' ? (result?.right ? 'is-right' : 'is-wrong') : ''}`}>
        <span ref={bigRef} className="sim-clock" hidden={!numbers} aria-hidden="true">
          {/* one box per character, so the number doesn't wobble as digits change */}
          {Array.from({ length: 5 }, (_, i) => (
            <i key={i} />
          ))}
        </span>
        {!numbers && !moving && <span key={step.id}>{step.id === 'start' ? 'Perfect boiled eggs' : step.big === 'result' ? (allGold(won) ? 'All gold!' : result?.title) : ''}</span>}
      </div>

      <div className="sim-canvas">
        {/* the line you draw to slice the egg */}
        <svg className="sim-draw" aria-hidden="true">
          <polyline ref={(el) => {
            game.drawLine = el ? (points) => el.setAttribute('points', points ? points.map((p) => p.join(',')).join(' ') : '') : null;
          }} />
        </svg>
        <Canvas
          shadows={OFF.has('shadow') ? false : 'percentage'}
          dpr={CAPTURE ? 1 : Math.min(DPR[quality], window.devicePixelRatio || 1)}
          frameloop={CAPTURE ? 'never' : 'always'}
          camera={{ position: [0, 4, 6], fov: 34, near: 0.3, far: 30 }}
          style={{ touchAction: 'none' }}
          gl={{ antialias: false, alpha: true, preserveDrawingBuffer: !!CAPTURE }}
        >
          {!FORCED_QUALITY && !CAPTURE && <QualityGovernor quality={quality} setQuality={setQuality} />}
          <Suspense fallback={null}>
            <Scene heatRef={heatRef} game={game} tags={tags} onEgg={onEgg} onHeat={setHeat} tick={tick} />
            <Probe game={game} label={probe} />
            <Director
              game={game}
              shot={learning ? step.close : step.shot}
              cut={CAPTURE > 0}
              onReady={() => setReady(true)}
              onMove={(on) => {
                game.moving = on;
                setMoving(on);
              }}
            />
            <BoilGauge game={game} el={gauge} />
            <HalfLabels game={game} el={halves} />
            <LevelGauge game={game} el={levelGauge} />
            <Cutaway game={game} el={cutaway} />
            <Pointers game={game} kind={done || (learning && lab !== 'heat' && lab !== 'high') ? null : step.arrow} svg={arrow} />
            {CAPTURE ? <CaptureDirector heatRef={heatRef} onDone={setSheet} /> : params.has('fps') && <FpsMeter target={fpsRef} quality={quality} />}
          </Suspense>
          <Post quality={quality} />
        </Canvas>
      </div>

      {/* film bars close in while the camera travels */}
      <div className="sim-bars" aria-hidden="true" />
      <svg className="sim-arrow" ref={arrow} aria-hidden="true">
        <defs>
          <marker id="sim-head" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto">
            <path d="M0 0L10 5L0 10Z" fill="#ffb21a" />
          </marker>
        </defs>
        <circle r="38" />
        <path markerEnd="url(#sim-head)" />
      </svg>
      <div className="sim-halves" ref={halves}>
        {step.id === 'result' && result?.story?.compare && (
          <>
            <p><b>Your egg</b> reached {result.peak}°F</p>
            <p><b>If it stopped cooking</b> at {result.lift}°F</p>
          </>
        )}
      </div>
      <div className="sim-level" ref={levelGauge} aria-hidden="true">
        <i />
        <span>Line</span>
      </div>
      <div className="sim-boil" ref={gauge} aria-hidden="true">
        <i />
        <b />
        <p>
          <span>Calm</span>
          <span>Gentle</span>
          <span>Wild</span>
        </p>
      </div>
      <p className="sim-probe" ref={probe} aria-hidden="true">
        <i />
        <b />
        <span />
      </p>
      <div className="sim-tags" aria-hidden="true">
        {Array.from({ length: EGG_COUNT }, (_, i) => (
          <p key={i} ref={(el) => (tags.current[i] = el)}>
            <b />
            <span />
            <i className="sim-aim" />
          </p>
        ))}
      </div>

      <header className="sim-top">
        <a href="./">AI Chef</a>
        {playing && (
          <ol className="sim-progress" aria-label={`Step ${index} of ${COUNT}`}>
            {STEPS.slice(1, -1).map((s, i) => (
              <li key={s.id} className={i + 1 < index || (i + 1 === index && done) ? 'is-done' : i + 1 === index ? 'is-now' : ''} />
            ))}
          </ol>
        )}
        {playing && <MedalTray won={won} flying={popping} />}
        <button type="button" className="sim-sound" aria-pressed={!muted} onClick={() => setMuted(game.audio.toggle())}>
          {muted ? 'Sound off' : 'Sound on'}
        </button>
      </header>
      {popping && <MedalPop key={popping} kind={popping} medal={won[popping]} onLand={() => setPopping(null)} />}

      {step.id === 'start' && (
        <div className="sim-start">
          <p>Cook an egg with a firm white and a runny yolk. You’ll see the heat move through it.</p>
          <button type="button" className="sim-action" onClick={() => (game.audio.press(), travel('pour'))}>
            Start cooking
          </button>
        </div>
      )}

      {playing && (
        <Board goal={goal} index={index} name={step.id + (learning ? lab + warm : '')}>
          {learning ? (
            <BoilLab game={game} phase={lab} go={goLab} />
          ) : (
            <>
              <h2>{done && step.cheer ? (typeof step.cheer === 'function' ? step.cheer(game) : step.cheer) : say}</h2>
              <p>{typeof step.why === 'function' ? step.why(game) : step.why}</p>
              {step.button && (
                <button type="button" className="sim-action" data-assist={/for me$/.test(label)} disabled={moving || done || (step.id === 'ice' && game.eggs[game.focus]?.ice?.auto) || (step.id === 'watch' && game.autoHeat) || (step.id === 'boil' && game.autoBoil)} onClick={() => (game.audio.press(), step.press(game))}>
                  {label}
                </button>
              )}
            </>
          )}
        </Board>
      )}
      <canvas className="cutaway" ref={cutaway} role="img" aria-label="The pot, cut open. Water molecules move faster as the water warms. Once it boils, some break free and fly out as gas." />

      {step.id === 'result' && result && (
        <Board goal={goal} index={0} name="result">
          <h2>{result.kind}, {result.time}</h2>
          <p>{result.story ? result.story.say : `${result.why} ${result.retry}`}</p>
          {result.story?.hint && <p className="sim-hint">{result.story.hint}</p>}
          <ul className="sim-won">
            {MEDALS.map(({ id, name }) => (
              <li key={id} title={won[id]?.note}>
                <Medal kind={id} grade={won[id]?.grade} />
                <b>{name}</b>
                <span>{won[id]?.grade ?? 'Unplayed'}</span>
                <span className="visually-hidden">{won[id]?.note}</span>
              </li>
            ))}
          </ul>
          {won.flame && won.flame.grade !== 'gold' && !result.story && (
            <button type="button" className="sim-relight" onClick={relight}>
              Retry flame
            </button>
          )}
          <p className="board-next">
            {missed ? `Try ${GOALS[goal].name.toLowerCase()} again.` : nextUp ? `Next order: ${GOALS[nextUp].name.toLowerCase()}, with a ${GOALS[nextUp].want}.` : 'You cooked all three. Cook any egg again.'}
          </p>
          <div className="sim-goals">
            {Object.entries(GOALS).map(([id, g]) => (
              <button type="button" key={id} className={id === nextUp ? 'is-next' : ''} onClick={() => again(id)}>
                <EggPicture yolk={g.yolk} shine={g.shine} />
                <b>{g.name}</b>
                <span className={records[id] ? 'is-earned' : ''}>{records[id] || g.want}</span>
              </button>
            ))}
          </div>
        </Board>
      )}

      <aside className="sim-side">
        {graph && step.big === 'clock' && <Monitor game={game} />}
        <p className="sim-scale" style={{ '--ramp': `linear-gradient(90deg in srgb-linear, ${HEAT_STOPS.join(', ')})` }}>
          <span>Egg · 40°F</span>
          <i />
          <span>212°F</span>
        </p>
      </aside>

      {playing && index >= at('boil') && index <= at('lift') && (
        <label className="sim-burner">
          Burner heat
          <input type="range" min="0" max="1" step="0.05" value={heat} aria-valuetext={level} onChange={(e) => setHeat(+e.target.value)} />
        </label>
      )}
      {playing && index >= at('thermal') && (
        <div className="sim-views">
          {step.big === 'clock' && (
            <button type="button" aria-pressed={graph} onClick={() => setGraph(!graph)}>Graph</button>
          )}
          <button
            type="button"
            className={`sim-thermal ${step.spotlight === 'thermal' && !done ? 'is-spotlit' : ''}`}
            aria-pressed={thermal}
            onClick={() => {
              game.audio.camera();
              showHeat(!thermal);
            }}
          >
            Thermal
          </button>
          <button
            type="button"
            aria-pressed={above}
            onClick={() => {
              game.audio.press();
              game.aboveTarget = above ? 0 : 1;
              setAbove(!above);
            }}
          >
            From above
          </button>
        </div>
      )}

      {params.has('fps') && <p className="spike-fps" ref={fpsRef} aria-hidden="true" />}
      {sheet && !STILL && (
        <div className="spike-sheet">
          <p>{sheet.note}</p>
          <img src={sheet.url} alt="Captured frames" />
        </div>
      )}
    </main>
  );
}

// A kind of boiled egg, as a picture.
function EggPicture({ yolk, shine }) {
  return (
    <svg viewBox="0 0 60 74" aria-hidden="true">
      <path d="M30 3 C46 3 57 26 57 43 C57 61 45 71 30 71 C15 71 3 61 3 43 C3 26 14 3 30 3 Z" fill="#fffdf6" stroke="#d9c6a3" strokeWidth="2.5" />
      <circle cx="30" cy="44" r="16.5" fill={yolk} />
      {shine && <ellipse cx="24.5" cy="37.5" rx="5" ry="3" fill="#fff" opacity="0.75" transform="rotate(-28 24.5 37.5)" />}
    </svg>
  );
}

// A burst of gold when an order is right.
const SPARKS = 46;
function Sparks({ game }) {
  const mesh = useRef();
  const list = useMemo(() => Array.from({ length: SPARKS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 })), []);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  game.celebrate = (at) => {
    for (const o of list) {
      const a = Math.random() * Math.PI * 2;
      const out = 0.5 + Math.random() * 1.6;
      o.life = 1;
      o.p.copy(at).add(tmp.position.set(0, 0.3, 0));
      o.v.set(Math.cos(a) * out, 2.4 + Math.random() * 2.6, Math.sin(a) * out);
      o.s = 0.012 + Math.random() * 0.018;
    }
  };
  useFrame((_, raw) => {
    const dt = Math.min(raw, 1 / 30);
    let n = 0;
    for (const o of list) {
      if (o.life <= 0) continue;
      o.life -= dt / 1.5;
      o.v.y -= 7 * dt;
      o.p.addScaledVector(o.v, dt);
      if (o.p.y < 0.04) {
        o.p.y = 0.04;
        o.v.multiplyScalar(0.5).setY(Math.abs(o.v.y) * 0.5);
      }
      tmp.position.copy(o.p);
      tmp.scale.setScalar(o.s * Math.min(1, Math.max(0, o.life) * 3));
      tmp.updateMatrix();
      mesh.current.setMatrixAt(n++, tmp.matrix);
    }
    mesh.current.count = n;
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[null, null, SPARKS]} frustumCulled={false}>
      <sphereGeometry args={[1, 12, 8]} />
      <meshStandardMaterial color="#ffb21a" emissive="#ff9a00" emissiveIntensity={0.9} roughness={0.3} />
    </instancedMesh>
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

function Scene({ heatRef, game, tags, onEgg, onHeat, tick }) {
  useViews(game);
  // The water warms and cools toward what the burner can hold, and never goes
  // past 212°F, where it boils. How hard it bubbles follows from both.
  useFrame((_, dt) => {
    if (game.autoBoil && game.step === 'boil') {
      const want = steady(game);
      if (Math.abs(want - heatRef.current) > 0.03) onHeat(want);
    }
    stepBoil(game, heatRef.current, Math.min(dt, 0.1));
    WATER_F.value = game.waterF;
    FLAME.sputter.value *= Math.exp(-Math.min(dt, 0.1) * 3.2);
    tick();
    game.audio?.update(dt, FLAME.heat.value, game.boil.current, game.pouring, game.fill);
  });
  return (
    <>
      <StudioLights />
      <PageShadow />
      <Table game={game} />
      <group visible={!['peel', 'open', 'result'].includes(game.step)}>
        <Stove game={game} heatRef={heatRef} onHeat={onHeat} />
      </group>
      <group position={[0, STOVE_H, 0]}>
        <Burner heatRef={heatRef} />
      </group>
      <Thermometer game={game} />
      <Jug game={game} />
      <Peel game={game} />
      <Sparks game={game} />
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
  const flare = useRef({ lit: heatRef.current > 0.05, k: 0 });
  useFrame(({ clock }, dt) => {
    flameMat.uniforms.time.value = clock.elapsedTime;
    // catching light: a quick flare that settles
    const lit = heatRef.current > 0.05;
    if (lit && !flare.current.lit) flare.current.k = 1;
    flare.current = { lit, k: Math.max(0, flare.current.k - dt * 2.4) };
    const want = (lit ? Math.max(0.16, heatRef.current) : 0) + flare.current.k * 0.75;
    flameMat.uniforms.heat.value += (want - flameMat.uniforms.heat.value) * (1 - Math.exp(-dt * 11));
  });
  const ironMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: '#141517', roughness: 0.58, metalness: 0.45, envMapIntensity: 0.3 });
    withShineVariation(m, 9, 0.5);
    return withThermal(m, 'mix(75.0, mix(430.0, 105.0, smoothstep(0.5, 1.2, length(tw.xz))), burnerHeat * 0.4 + 0.6 * step(0.05, burnerHeat))');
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
        <planeGeometry args={[2.5, 2.5]} />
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
    uniforms: { ...FLAME, ...thermalUniforms() },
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
      ${THERMAL_GLSL}
      uniform float heat;
      uniform float sputter;
      varying float vY;
      void main() {
        // water on the burner turns the flames yellow for a moment
        vec3 core = mix(vec3(0.12, 0.55, 2.4), vec3(1.7, 0.5, 0.03), sputter);
        vec3 tip = mix(vec3(0.05, 0.14, 1.3), vec3(1.5, 0.22, 0.01), sputter);
        float a = pow(clamp(1.0 - vY, 0.0, 1.0), 1.3) /* clamp: edge smoothing can push vY past 1, and pow of a negative is invalid */ * smoothstep(0.0, 0.06, vY);
        gl_FragColor = vec4(mix(mix(core, tip, vY), vec3(0.15, 0.12, 0.075), thermal) * a * heat, 0.0);
      }
    `,
  });
}

// A soft blue pool of light on the burner, painted on (a real light would shine into the pot).
function makeGlowMaterial(flameMat) {
  return new THREE.ShaderMaterial({
    uniforms: { heat: FLAME.heat, time: FLAME.time, sputter: FLAME.sputter, ...thermalUniforms() },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    premultipliedAlpha: true,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float heat; uniform float time; uniform float sputter; uniform float thermal; varying vec2 vUv;
      void main(){
        float r = length(vUv - 0.5) * 2.0;
        float ring = exp(-pow(abs(r - 0.55) / 0.2, 2.0));
        float flicker = 0.9 + 0.1 * sin(time * 17.0);
        gl_FragColor = vec4(mix(vec3(0.3, 0.5, 1.0), vec3(2.6, 1.1, 0.15), sputter) * ring * heat * 0.2 * flicker * (1.0 - thermal), 0.0);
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
  const [redMat, rimMat] = useMemo(
    () => [
      withThermal(new THREE.MeshPhysicalMaterial({ color: POT_RED, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }), 'mix(waterF * 0.8, 98.0, smoothstep(1.12, 1.36, abs(tw.x)))'),
      withThermal(new THREE.MeshPhysicalMaterial({ color: '#26262b', roughness: 0.38, metalness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.25 }), 'waterF * 0.87'),
    ],
    []
  );
  const red = <primitive object={redMat} attach="material" />;
  // enamel pots have a dark rim edge; it frames the water and breaks up the red
  const rim = <primitive object={rimMat} attach="material" />;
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
      shader.uniforms.sputter = FLAME.sputter;
      shader.uniforms.cut = CUT;
      shader.uniforms.waterY = WATER_Y;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;\nuniform float flameHeat;\nuniform float sputter;\nuniform float flameTime;\nuniform float cut;\nuniform float waterY;\n' + ENAMEL_SPECK + NOISE)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           if (vLocal.y > cut) discard;
           float rr = length(vLocal.xz);
           bool outside = rr > ${(R_IN + 0.02).toFixed(3)} || vLocal.y < 0.04;
           vec2 sp = vec2(atan(vLocal.z, vLocal.x) * 22.0, vLocal.y * 22.0);
           vec3 inner = enamelColor(${ENAMEL}, sp);
           // water takes out more red the deeper you look through it
           inner *= mix(vec3(1.0), vec3(0.3, 0.66, 0.7), smoothstep(waterY + 0.01, waterY - 0.64, vLocal.y));
           // the line to fill to: a bold yellow band with dark edges, easy to read against the water
           float fromLine = abs(vLocal.y - ${SURFACE_Y.toFixed(3)});
           inner = mix(inner, vec3(0.02, 0.05, 0.08), 1.0 - smoothstep(0.024, 0.03, fromLine));
           inner = mix(inner, vec3(1.0, 0.45, 0.012), 1.0 - smoothstep(0.017, 0.022, fromLine));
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
           if (outside) outgoingLight += mix(vec3(0.06, 0.24, 1.0), vec3(2.4, 0.95, 0.1), sputter) * wash * flameHeat * 0.55;
           else {
             // light bouncing around inside the white enamel, turning aqua with depth under water
             float depth = clamp((waterY - vLocal.y) / 0.74, 0.0, 1.0);
             outgoingLight += diffuseColor.rgb * mix(vec3(0.16, 0.14, 0.11), vec3(0.02, 0.13, 0.16), depth);
           }
           #include <opaque_fragment>`
        );
    };
    return withThermal(m, 'mix(waterF * 0.93, 340.0, smoothstep(0.42, 0.0, tp.y) * burnerHeat)');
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

  const surface = useRef();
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

  const [bloopMat, dropletMat, foamMat] = useMemo(
    () => [
      withThermal(new THREE.MeshPhysicalMaterial({ color: '#e9fbf8', roughness: 0.08, clearcoat: 0.6, transparent: true, opacity: 0.32, depthWrite: false }), 'waterF'),
      withThermal(new THREE.MeshPhysicalMaterial({ color: '#e2fbff', roughness: 0.02, clearcoat: 1, envMapIntensity: 2 }), 'waterF * 0.95'),
      withThermal(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 }), 'waterF * 0.97'),
    ],
    []
  );
  const take = (list) => list.find((o) => !o.alive);

  game.sim = sim;
  // An egg going in or coming out: a crown of droplets on top of the waves.
  game.splash = (x, z, strength) => {
    game.audio?.splash(strength);
    const n = Math.round(6 + 26 * strength);
    for (let i = 0; i < n; i++) {
      const p = take(state.droplets);
      if (!p) break;
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const out = 0.3 + Math.random() * 0.75 * strength;
      Object.assign(p, {
        alive: true,
        x: x + Math.cos(a) * 0.2,
        y: WATER_Y.value,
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

  // Too wild: a few fat drops jump the rim, run down the red and hit the burner.
  game.spill = () => {
    const side = Math.random() * Math.PI * 2;
    for (let i = 0; i < 9; i++) {
      const p = take(state.droplets);
      if (!p) break;
      const a = side + (Math.random() - 0.5) * 0.9;
      const out = 0.75 + Math.random() * 0.8;
      Object.assign(p, {
        alive: true, over: true,
        x: Math.cos(a) * 0.82, y: POT_H, z: Math.sin(a) * 0.82,
        vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: 1.5 + Math.random() * 1.3,
        size: 0.025 + Math.random() * 0.035,
      });
    }
    sim.drop(...toUv(Math.cos(side) * 0.6, Math.sin(side) * 0.6), 0.16, 0.05);
    game.audio?.splash(0.25);
    setTimeout(() => {
      FLAME.sputter.value = 1;
      game.audio?.sizzle();
    }, 330);
  };
  // The stream from the jug landing: a dent, ripples, and a few flecks thrown up.
  game.spatter = (x, z) => {
    const [u, v] = toUv(x, z);
    sim.drop(u, v, 0.045, -0.011 - Math.random() * 0.012);
    if (Math.random() > 0.55) return;
    const p = take(state.droplets);
    if (!p) return;
    const a = Math.random() * Math.PI * 2;
    const out = 0.25 + Math.random() * 0.6;
    Object.assign(p, { alive: true, x, y: WATER_Y.value + 0.01, z, vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: 0.7 + Math.random() * 1.3, size: 0.01 + Math.random() * 0.02 });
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
      if (b.y > WATER_Y.value - b.size * 0.4) {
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
            Object.assign(p, { alive: true, x: b.x, y: WATER_Y.value, z: b.z, vx: Math.cos(a) * 0.35, vz: Math.sin(a) * 0.35, vy: 0.9 + Math.random() * 1.1 * heat, size: 0.012 + Math.random() * 0.018 });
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
      tmp.position.set(d.x, WATER_Y.value, d.z);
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
      if (p.over) {
        if (p.y < STOVE_H + 0.02 - POT_Y - (r > 1.34 ? STOVE_H : 0)) {
          p.alive = p.over = false;
          continue;
        }
      } else if (r > 0.94) {
        p.x *= 0.94 / r;
        p.z *= 0.94 / r;
        p.vx *= -0.4;
        p.vz *= -0.4;
      }
      if (!p.over && p.y < WATER_Y.value && p.vy < 0) {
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
      tmp.position.set(Math.cos(a) * r, WATER_Y.value + Math.sin(t * 6 + i) * 0.006, Math.sin(a) * r);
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

    surface.current.position.y = WATER_Y.value;
    surface.current.visible = game.fill > 0.004 && !OFF.has('water');
    floorMat.userData.strength.value = THREE.MathUtils.smoothstep(game.fill, 0, 0.5);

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

      <mesh ref={surface} position={[0, SURFACE_Y, 0]} rotation-x={-Math.PI / 2} material={waterMat} onPointerMove={poke}>
        <planeGeometry args={[BOUNDS, BOUNDS, 127, 127]} />
      </mesh>

      <instancedMesh ref={bloops} args={[null, null, MAX_BLOOPS]} frustumCulled={false}>
        <sphereGeometry args={[1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <primitive object={bloopMat} attach="material" />
      </instancedMesh>

      <instancedMesh ref={droplets} args={[null, null, MAX_DROPLETS]} frustumCulled={false} castShadow>
        <sphereGeometry args={[1, 14, 10]} />
        <primitive object={dropletMat} attach="material" />
      </instancedMesh>

      <instancedMesh ref={foam} args={[null, null, FOAM]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 8]} />
        <primitive object={foamMat} attach="material" />
      </instancedMesh>
    </group>
  );
}

// Air bubbles under water: see-through middle, bright silvery rim, a sharp highlight.
function BubbleMaterial() {
  const m = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: thermalUniforms(),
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
          ${THERMAL_GLSL}
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vec3 n = normalize(vN);
            vec3 v = normalize(vV);
            float f = pow(clamp(1.0 - abs(dot(n, v)), 0.0, 1.0), 1.6); // clamp: rounding can make this negative, which pow can't take
            float spec = pow(max(dot(reflect(-v, n), normalize(vec3(-0.4, 0.9, 0.3))), 0.0), 40.0);
            vec3 c = mix(vec3(0.88, 0.95, 0.98), vec3(0.98), f) + spec * 0.9;
            c = mix(c, heatColor(waterF + 40.0), thermal);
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
    const warm = THREE.MathUtils.smoothstep(game.waterF, 110, 185); // cold water doesn't steam
    const rate = warm * (10 + amount * 30);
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
    uniforms: { time: { value: 0 }, ...thermalUniforms() },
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
      ${THERMAL_GLSL}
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
        col = mix(col, heatColor(205.0 - 62.0 * max(0.0, vWorld.y - 1.2)), thermal); // steam cools as it climbs
        gl_FragColor = vec4(col, a * (1.0 - 0.35 * thermal));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

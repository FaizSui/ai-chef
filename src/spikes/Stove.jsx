import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { POT_Y, STOVE_H } from './dims.js';
import { withThermal } from './thermal.js';

// A one-burner camping stove with a knob you turn right on the stove, and a
// thermometer standing in the pot.

const SWEEP = (270 * Math.PI) / 180;
const TILT = 0.52; // how far the control dial leans toward you
const DIAL = [0, 0.47, 1.5];

// A disc with rounded edges.
function puck(radius, height, bevel) {
  const pts = [new THREE.Vector2(0, 0)];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(radius - bevel + Math.sin(a) * bevel, bevel - Math.cos(a) * bevel));
  }
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(radius - bevel + Math.cos(a) * bevel, height - bevel + Math.sin(a) * bevel));
  }
  pts.push(new THREE.Vector2(0, height));
  return new THREE.LatheGeometry(pts, 96);
}

// A texture drawn in code, redrawn once the page's font has loaded.
function useDrawing(w, h, draw) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, [w, h]);
  useEffect(() => {
    const paint = () => {
      const ctx = texture.image.getContext('2d');
      ctx.clearRect(0, 0, w, h);
      draw(ctx);
      texture.needsUpdate = true;
    };
    paint();
    document.fonts.load('40px "Lilita One"').then(paint);
  }, [texture]); // eslint-disable-line react-hooks/exhaustive-deps
  return texture;
}

function drawDial(ctx) {
  const c = 256;
  const at = (heat) => (-225 + heat * 270) * (Math.PI / 180); // canvas angle for a heat setting
  ctx.lineWidth = 15;
  for (const [a, b, color] of [[0, 0.06, '#b7a98c'], [0.06, 0.43, '#8fc1ea'], [0.43, 0.8, '#2f7fd6'], [0.8, 1, '#e0561f']]) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(c, c, 152, at(a) + 0.02, at(b) - 0.02);
    ctx.stroke();
  }
  ctx.fillStyle = '#2b2a2c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [heat, word, r, px] of [[-0.03, 'Off', 196, 46], [0.24, 'Low', 204, 46], [0.615, 'Boil', 204, 56], [1.03, 'High', 196, 46]]) {
    ctx.font = `${px}px "Lilita One"`;
    ctx.fillText(word, c + Math.cos(at(heat)) * r, c + Math.sin(at(heat)) * r);
  }
}

export function Stove({ game, heatRef, onHeat }) {
  const { gl, camera } = useThree();
  const knob = useRef();
  const turn = useRef(null);
  const shown = useRef(heatRef.current);
  const notch = useRef(Math.round(heatRef.current * 20));
  const geo = useMemo(() => ({ body: puck(1.34, STOVE_H, 0.17), dial: puck(0.66, 0.34, 0.1), knob: puck(0.3, 0.17, 0.055) }), []);
  const [cream, red, pale] = useMemo(
    () => [
      withThermal(new THREE.MeshPhysicalMaterial({ color: '#eee0c6', roughness: 0.34, clearcoat: 0.9, clearcoatRoughness: 0.14 }), 'mix(74.0, 74.0 + 110.0 * (1.0 - smoothstep(0.85, 1.35, length(tw.xz))), step(0.05, burnerHeat))'),
      withThermal(new THREE.MeshPhysicalMaterial({ color: '#c8281e', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }), '78.0'),
      withThermal(new THREE.MeshPhysicalMaterial({ color: '#fff4de', roughness: 0.4, clearcoat: 0.6 }), '78.0'),
    ],
    []
  );
  const print = useDrawing(512, 512, drawDial);
  const printMat = useMemo(() => withThermal(new THREE.MeshStandardMaterial({ map: print, transparent: true, roughness: 0.5 }), '80.0', { amount: 0.6 }), [print]);

  const set = (v) => {
    const next = THREE.MathUtils.clamp(v, 0, 1);
    const n = Math.round(next * 20);
    if (n !== notch.current) {
      notch.current = n;
      game.audio?.tick();
    }
    onHeat(next);
  };
  const locked = () => game.moving || (game.step === 'boil' && ['boiling', 'same', 'name'].includes(game.lab)) || ['start', 'pour', 'ice', 'peel', 'open', 'result'].includes(game.step);
  const center = useMemo(() => new THREE.Vector3(), []);
  // Angle of the pointer around the knob, as seen on screen.
  const angle = (e) => {
    const box = gl.domElement.getBoundingClientRect();
    knob.current.getWorldPosition(center).project(camera);
    const x = box.left + (center.x * 0.5 + 0.5) * box.width;
    const y = box.top + (0.5 - center.y * 0.5) * box.height;
    return Math.atan2((e.clientY - y) * 1.2, e.clientX - x); // the dial is seen at a slant
  };

  useEffect(() => {
    const move = (e) => {
      const d = turn.current;
      if (!d) return;
      const a = angle(e);
      let delta = a - d.at;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      d.at = a;
      d.heat = THREE.MathUtils.clamp(d.heat + delta / SWEEP, 0, 1);
      set(d.heat);
    };
    const up = () => {
      if (turn.current) gl.domElement.style.cursor = '';
      turn.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  });

  useFrame((_, dt) => {
    shown.current += (heatRef.current - shown.current) * (1 - Math.exp(-dt * 22));
    knob.current.rotation.y = SWEEP / 2 - shown.current * SWEEP;
    knob.current.getWorldPosition(game.knobPos);
    game.turning = Boolean(turn.current);
  });

  return (
    <group>
      <mesh geometry={geo.body} material={cream} castShadow receiveShadow />
      <group position={DIAL} rotation-x={TILT}>
        <mesh geometry={geo.dial} material={cream} position={[0, -0.34, 0]} castShadow receiveShadow />
        <mesh position={[0, 0.004, 0]} rotation-x={-Math.PI / 2} material={printMat} receiveShadow>
          <planeGeometry args={[1.2, 1.2]} />
        </mesh>
        <group ref={knob}>
          <mesh geometry={geo.knob} material={red} castShadow />
          <mesh position={[0, 0.165, -0.14]} material={pale}>
            <boxGeometry args={[0.05, 0.03, 0.22]} />
          </mesh>
        </group>
        <mesh
          visible={false}
          position={[0, 0.1, 0]}
          onPointerDown={(e) => {
            if (locked()) return;
            e.stopPropagation();
            gl.domElement.setPointerCapture?.(e.pointerId);
            gl.domElement.style.cursor = 'grabbing';
            turn.current = { at: angle(e.nativeEvent), heat: heatRef.current };
          }}
          onWheel={(e) => !locked() && set(heatRef.current - Math.sign(e.deltaY) * 0.05)}
          onPointerOver={() => !locked() && !turn.current && (gl.domElement.style.cursor = 'grab')}
          onPointerOut={() => !turn.current && (gl.domElement.style.cursor = '')}
        >
          <cylinderGeometry args={[0.56, 0.56, 0.3, 16]} />
        </mesh>
      </group>
    </group>
  );
}

const LOW = 60; // °F at the bottom of the thermometer's scale
const HIGH = 230;
const TUBE = 0.95; // length of the scale

function drawScale(ctx) {
  ctx.fillStyle = '#fff4de';
  ctx.beginPath();
  ctx.roundRect(4, 4, 184, 760, 60);
  ctx.fill();
  const y = (f) => 712 - ((f - LOW) / (HIGH - LOW)) * 631;
  ctx.fillStyle = '#2b2a2c';
  for (let f = 70; f <= 220; f += 10) ctx.fillRect(84, y(f) - 2, f % 50 === 0 ? 34 : 18, 4);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '40px "Lilita One"';
  for (const f of [100, 150]) ctx.fillText(f, 145, y(f) + 22);
  ctx.fillStyle = '#c8281e';
  ctx.fillRect(80, y(212) - 5, 92, 10);
  ctx.font = '46px "Lilita One"';
  ctx.fillText('212', 136, y(212) - 30);
}

export function Thermometer({ game }) {
  const column = useRef();
  const shown = useRef(game.waterF);
  const scale = useDrawing(192, 768, drawScale);
  const mats = useMemo(
    () => ({
      plate: withThermal(new THREE.MeshStandardMaterial({ map: scale, transparent: true, roughness: 0.5 }), 'mix(waterF, 80.0, 0.5)'),
      red: withThermal(new THREE.MeshPhysicalMaterial({ color: '#e02a1c', emissive: '#5a0500', roughness: 0.25, clearcoat: 1 }), 'waterF'),
      steel: withThermal(new THREE.MeshStandardMaterial({ color: '#b9c0c4', roughness: 0.3, metalness: 0.9 }), 'waterF'),
      glass: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.22, depthWrite: false }),
    }),
    [scale]
  );
  useFrame((_, dt) => {
    shown.current += (game.waterF - shown.current) * (1 - Math.exp(-dt * 6));
    column.current.scale.y = THREE.MathUtils.clamp((shown.current - LOW) / (HIGH - LOW), 0.02, 1) * TUBE;
  });
  return (
    <group position={[-0.62, POT_Y + 0.14, -0.52]} rotation={[-0.16, 0.12, 0.14]}>
      <mesh position={[0, 0.45, 0]} material={mats.steel} castShadow>
        <cylinderGeometry args={[0.03, 0.022, 0.9, 16]} />
      </mesh>
      <group position={[0, 0.88, 0]}>
        <mesh position={[0, 0.5, 0.004]} material={mats.plate} castShadow>
          <planeGeometry args={[0.28, 1.12]} />
        </mesh>
        <mesh position={[-0.06, 0.035, 0.03]} material={mats.red}>
          <sphereGeometry args={[0.048, 20, 16]} />
        </mesh>
        <group ref={column} position={[-0.06, 0.0, 0.03]}>
          <mesh position={[0, 0.5, 0]} material={mats.red}>
            <cylinderGeometry args={[0.02, 0.02, 1, 14]} />
          </mesh>
        </group>
        <mesh position={[-0.06, 0.48, 0.03]} material={mats.glass} renderOrder={7}>
          <capsuleGeometry args={[0.034, 0.94, 6, 16]} />
        </mesh>
      </group>
    </group>
  );
}

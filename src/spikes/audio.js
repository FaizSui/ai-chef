// All sound is made here from noise and sine waves: no files to download.
// A bubble rings like a tiny bell. Its pitch depends on its size (about 3 m/s
// divided by its radius, the Minnaert formula) and rises as it nears the surface.

const KEY = 'aichef:muted';
const VOLUME = 0.42; // everything goes through this; 1 is far too loud

export function createAudio() {
  let ctx = null;
  let out = null;
  let noise = null;
  let hiss = null;
  let rumble = null;
  let stream = null;
  let muted = localStorage.getItem(KEY) === '1';
  let due = 0;
  let wasLit = true;

  const start = () => {
    if (ctx) return void (ctx.state === 'suspended' && ctx.resume());
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const limiter = ctx.createDynamicsCompressor();
    out = ctx.createGain();
    out.gain.value = muted ? 0 : VOLUME;
    out.connect(limiter).connect(ctx.destination);

    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise = buffer;
    const loop = (type, freq, q) => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(out);
      src.start();
      gain.filter = filter;
      return gain;
    };
    hiss = loop('bandpass', 2600, 0.5); // gas
    rumble = loop('lowpass', 170, 0.8); // a rolling boil
    stream = loop('bandpass', 700, 0.9); // water pouring in
  };

  const tone = (at, from, to, length, level, type = 'sine') => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + Math.min(0.006, length * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.02);
  };
  const burst = (at, type, from, to, length, level, q = 0.8) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    src.connect(filter).connect(gain).connect(out);
    src.start(at, Math.random());
    src.stop(at + length + 0.02);
  };
  const bubble = (at, radiusMm, level) => {
    const pitch = 3000 / radiusMm;
    tone(at, pitch, pitch * (1.25 + Math.random() * 0.5), 0.025 + radiusMm * 0.009, level);
  };
  const play = (fn) => () => {
    start();
    if (ctx && !muted) fn(ctx.currentTime + 0.005);
  };

  return {
    start,
    get muted() {
      return muted;
    },
    toggle() {
      muted = !muted;
      localStorage.setItem(KEY, muted ? '1' : '0');
      start();
      out?.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, 0.03);
      return muted;
    },
    /** Call every frame: keeps the gas and the boil sounding like what's on screen. */
    update(dt, flame, boil, pouring = 0, fill = 1) {
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const lit = flame > 0.05;
      if (lit && !wasLit && !muted) burst(now, 'lowpass', 180, 900, 0.34, 0.7); // fwoomp
      wasLit = lit;
      hiss.gain.setTargetAtTime(lit ? 0.02 + flame * 0.06 : 0, now, 0.08);
      rumble.gain.setTargetAtTime(boil * boil * 1.5, now, 0.2);
      // a filling pot rings higher as the space above the water shrinks
      stream.gain.setTargetAtTime(pouring * 0.5, now, 0.06);
      stream.filter.frequency.setTargetAtTime(420 + fill * fill * 900, now, 0.1);
      if (muted) return;
      if (Math.random() < pouring * dt * 26) bubble(now + Math.random() * 0.03, 5.5 - fill * 2 + Math.random() * 4, 0.1 + Math.random() * 0.14);
      due += Math.min(dt, 0.1) * boil * (4 + boil * 24);
      while (due > 1) {
        due -= 1;
        bubble(now + Math.random() * 0.05, 2 + Math.random() * (2.5 + boil * 5), 0.06 + Math.random() * 0.16 * (0.5 + boil));
      }
    },
    splash: (strength) =>
      play((t) => {
        burst(t, 'bandpass', 1500, 420, 0.28 + strength * 0.2, 1.1 * strength + 0.25);
        for (let i = 0; i < 3 + strength * 7; i++) bubble(t + 0.04 + Math.random() * 0.35, 3 + Math.random() * 7, 0.32 * (0.5 + strength));
      })(),
    ice: play((t) => {
      const f = 1450 + Math.random() * 540;
      tone(t, f, f * 0.98, 0.085, 0.11);
      tone(t + 0.035, f * 1.52, f * 1.5, 0.055, 0.06);
    }),
    rattle: play((t) => {
      for (const d of [0, 0.05, 0.13]) tone(t + d, 730 + Math.random() * 80, 480, 0.046, 0.12);
    }),
    slice: play((t) => burst(t, 'bandpass', 1800 + Math.random() * 300, 700, 0.18, 0.16)),
    clink: play((t) => {
      tone(t, 2260 + Math.random() * 180, 2300, 0.07, 0.2);
      tone(t, 3720, 3650, 0.045, 0.11);
      burst(t, 'bandpass', 900, 500, 0.04, 0.1);
    }),
    crack: play((t) => {
      const pitch = 0.85 + Math.random() * 0.35;
      for (const delay of [0, 0.023, 0.071]) burst(t + delay, 'bandpass', 4100 * pitch, 850, 0.04, 0.58);
    }),
    /** A bit of shell coming away. Rises a little as the egg gets cleaner. */
    peel: (done) =>
      play((t) => {
        const pitch = 0.9 + done * 0.5 + Math.random() * 0.15;
        burst(t, 'highpass', 2600 * pitch, 5200 * pitch, 0.05, 0.26);
        burst(t + 0.018, 'bandpass', 1900 * pitch, 900, 0.035, 0.5, 1.6);
        tone(t + 0.4 + Math.random() * 0.12, 2900 * pitch, 2500 * pitch, 0.03, 0.05); // landing on the plate
      })(),
    /** Water hitting the hot burner. */
    sizzle: play((t) => {
      burst(t, 'bandpass', 900, 2600, 0.07, 0.5);
      burst(t + 0.12, 'highpass', 5200, 3000, 0.5, 0.3);
    }),
    /** A medal landing in the tray: brighter metal rings higher. */
    medal: (grade) =>
      play((t) => {
        const f = { gold: 1320, silver: 1100, bronze: 880 }[grade];
        tone(t, f, f, 0.5, 0.2, 'triangle');
        tone(t, f * 2.76, f * 2.76, 0.28, 0.07);
        if (grade === 'gold') tone(t + 0.09, f * 1.5, f * 1.5, 0.5, 0.18, 'triangle');
      })(),
    clean: play((t) => [784, 1175, 1568].forEach((f, i) => tone(t + 0.2 + i * 0.07, f, f, 0.3, 0.2, 'triangle'))),
    tick: play((t) => burst(t, 'bandpass', 3200, 1800, 0.018, 0.7, 2)),
    press: play((t) => {
      tone(t, 288 + Math.random() * 24, 190, 0.06, 0.34, 'triangle');
      burst(t, 'highpass', 2400, 2400, 0.012, 0.2);
    }),
    camera: play((t) => {
      tone(t, 520, 1250, 0.16, 0.16, 'triangle');
      tone(t + 0.09, 1250, 1700, 0.12, 0.12, 'triangle');
    }),
    win: play((t) => [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.085, f, f, 0.34, 0.34, 'triangle'))),
    miss: play((t) => {
      tone(t, 300, 225, 0.2, 0.32, 'triangle');
      tone(t + 0.17, 225, 160, 0.3, 0.32, 'triangle');
    }),
    /** For tests: how loud the output is right now. */
    meter() {
      const a = ctx.createAnalyser();
      out.connect(a);
      const d = new Float32Array(a.fftSize);
      return () => (a.getFloatTimeDomainData(d), Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length));
    },
  };
}

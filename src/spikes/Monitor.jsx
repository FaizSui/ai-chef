import { useEffect, useRef } from 'react';

// The egg monitor. On top: how hot the white and the middle of the yolk are, and
// what that means in words. Below: both climbing over time toward the band where
// egg is firm. Colors match the egg itself, and the white is always the upper line.

const FIRM_F = 159;
const X_MIN = 12 * 60; // the plot starts out 12 minutes wide
const PAD = { top: 4, right: 10, bottom: 22, left: 4 };
const SERIES = [
  { key: 1, id: 'white', name: 'White', color: '#f6eddb' },
  { key: 2, id: 'yolk', name: 'Yolk center', color: '#ffac1c' },
];
// what the hottest it has been so far has done to it (setting can't be undone)
const stateOf = (id, peak) => (id === 'white' ? (peak < 140 ? 'Raw' : peak < 160 ? 'Setting' : 'Firm') : peak < 149 ? 'Runny' : peak < 158 ? 'Thick' : 'Firm');

export function Monitor({ game }) {
  const root = useRef(null);
  useEffect(() => {
    const el = root.current;
    const svg = el.querySelector('svg');
    const get = (sel) => el.querySelector(sel);
    const set = (node, attrs) => Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
    const draw = () => {
      const w = svg.clientWidth;
      const h = svg.clientHeight;
      if (!w || !h) return;
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`); // drawn 1:1, so text never shrinks
      const e = game.eggs[game.focus];
      const log = e?.log ?? [];
      const span = Math.max(X_MIN, (log.at(-1)?.[0] ?? 0) * 1.05);
      const floor = h - PAD.bottom;
      const x = (t) => PAD.left + (t / span) * (w - PAD.left - PAD.right);
      const y = (f) => floor - 5 - ((f - 40) / 172) * (floor - 5 - PAD.top);
      set(get('[data-firm]'), { x: 0, y: 0, width: w, height: y(FIRM_F) });
      set(get('[data-firm-text]'), { x: 10, y: y(FIRM_F) / 2 + 5 });
      set(get('[data-floor]'), { x1: 0, x2: w, y1: floor, y2: floor });
      const step = span > 900 ? 10 : 4;
      el.querySelectorAll('[data-tick]').forEach((t, i) => {
        const min = i * step;
        const at = x(min * 60);
        set(t, { x: at, y: h - 4, visibility: at < w - 12 ? 'visible' : 'hidden', 'text-anchor': i ? 'middle' : 'start' });
        t.textContent = i ? `${min}` : '0 min';
      });
      for (const s of SERIES) {
        const points = log.length ? [[0, 40, 40], ...log] : [];
        set(get(`[data-line="${s.id}"]`), { d: points.length ? `M${points.map((p) => `${x(p[0]).toFixed(1)} ${y(p[s.key]).toFixed(1)}`).join('L')}` : '' });
        const last = log.at(-1);
        const dot = get(`[data-dot="${s.id}"]`);
        set(dot, { visibility: last ? 'visible' : 'hidden', cx: last ? x(last[0]) : 0, cy: last ? y(last[s.key]) : 0 });
        const box = get(`[data-read="${s.id}"]`);
        box.querySelector('b').textContent = `${Math.round(last?.[s.key] ?? 40)}°F`;
        const state = stateOf(s.id, last ? Math.max(...log.map((p) => p[s.key])) : 40);
        const chip = box.querySelector('i');
        if (chip.textContent !== state) chip.textContent = state;
        chip.classList.toggle('is-firm', state === 'Firm');
      }
    };
    draw();
    const timer = setInterval(draw, 100);
    return () => clearInterval(timer);
  }, [game]);

  return (
    <figure className="sim-monitor" ref={root}>
      <figcaption>Inside the egg</figcaption>
      <div className="sim-readouts">
        {SERIES.map((s) => (
          <p key={s.id} data-read={s.id} style={{ '--line': s.color }}>
            <span>{s.name}</span>
            <b>40°F</b>
            <i>Raw</i>
          </p>
        ))}
      </div>
      <svg role="img" aria-label="Temperature of the egg white and yolk center over time, with the zone where egg turns firm">
        <rect data-firm className="sim-monitor-firm" />
        <text data-firm-text className="sim-monitor-zone">
          Firm zone
        </text>
        <line data-floor className="sim-monitor-floor" />
        {[0, 1, 2, 3].map((i) => (
          <text key={i} data-tick className="sim-monitor-tick" />
        ))}
        {SERIES.map((s) => (
          <path key={s.id} data-line={s.id} fill="none" stroke={s.color} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {SERIES.map((s) => (
          <circle key={s.id} data-dot={s.id} r="6" fill={s.color} stroke="#182125" strokeWidth="3" />
        ))}
      </svg>
    </figure>
  );
}

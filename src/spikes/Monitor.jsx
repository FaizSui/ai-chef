import { useEffect, useRef } from 'react';

// Live graph of the egg in the water: how hot the white next to the yolk and the
// middle of the yolk are. Both firm up at about the same temperature, so one line
// on the graph explains every kind of boiled egg.

const H = 132;
const X = { left: 4, right: 84 };
const SET_F = 159;
const SERIES = [
  { key: 1, name: 'White', color: '#3f9fd8' },
  { key: 2, name: 'Yolk middle', color: '#cc8410' },
];
const y = (f) => H - 8 - ((f - 40) / (212 - 40)) * (H - 16);

export function Monitor({ game }) {
  const root = useRef(null);
  useEffect(() => {
    const timer = setInterval(() => {
      const el = root.current;
      const e = game.eggs[game.focus];
      if (!el || !e) return;
      const log = e.log;
      // the drawing is as wide as the space it's given, so text never shrinks
      const svg = el.querySelector('svg');
      const W = Math.max(200, (H * svg.clientWidth) / (svg.clientHeight || H)) || 250;
      svg.setAttribute('viewBox', `0 0 ${W.toFixed(1)} ${H}`);
      el.querySelector('rect').setAttribute('width', W - X.left - 4);
      el.querySelectorAll('line').forEach((l) => l.setAttribute('x2', W - 4));
      const span = Math.max(720, e.time * 1.04);
      const x = (t) => X.left + (t / span) * (W - X.left - X.right);
      const last = log[log.length - 1] || [0, 40, 40];
      el.classList.toggle('is-empty', log.length < 2);
      // keep the two end labels from sitting on top of each other
      const ends = SERIES.map((s) => y(last[s.key]));
      const gap = 33 - Math.abs(ends[0] - ends[1]);
      if (gap > 0) {
        ends[0] -= gap / 2;
        ends[1] += gap / 2;
      }
      SERIES.forEach((s, i) => {
        el.querySelector(`[data-line="${s.key}"]`).setAttribute('d', log.length ? `M${log.map((p) => `${x(p[0]).toFixed(1)} ${y(p[s.key]).toFixed(1)}`).join('L')}` : '');
        const dot = el.querySelector(`[data-dot="${s.key}"]`);
        dot.setAttribute('cx', x(last[0]));
        dot.setAttribute('cy', y(last[s.key]));
        const label = el.querySelector(`[data-label="${s.key}"]`);
        label.setAttribute('transform', `translate(${(x(last[0]) + 9).toFixed(1)} ${Math.min(H - 16, Math.max(10, ends[i])).toFixed(1)})`);
        label.querySelector('tspan').textContent = `${Math.round(last[s.key])}°F`;
      });
    }, 120);
    return () => clearInterval(timer);
  }, [game]);

  return (
    <figure className="sim-monitor is-empty" ref={root}>
      <figcaption>Inside the egg</figcaption>
      <svg viewBox={`0 0 250 ${H}`} role="img" aria-label="Temperature of the egg white and the middle of the yolk over time">
        <rect x={X.left} y={y(212)} width="242" height={y(SET_F) - y(212)} className="sim-monitor-firm" />
        <line x1={X.left} x2="246" y1={y(SET_F)} y2={y(SET_F)} className="sim-monitor-set" />
        <line x1={X.left} x2="246" y1={H - 8} y2={H - 8} className="sim-monitor-axis" />
        {SERIES.map((s) => (
          <g key={s.key}>
            <path data-line={s.key} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            <circle data-dot={s.key} r="4.5" fill={s.color} stroke="#1a2327" strokeWidth="2" />
            <text data-label={s.key} className="sim-monitor-label">
              <tspan x="0" className="sim-monitor-value" />
              <tspan x="0" dy="13">
                {s.name}
              </tspan>
            </text>
          </g>
        ))}
        <text x={X.left + 6} y={y(SET_F) - 6} className="sim-monitor-note">
          Firm above here
        </text>
      </svg>
      <p>Drop an egg in to start.</p>
    </figure>
  );
}

import { useRef } from 'react';

// A chunky stove knob. Turn it by dragging around it, with the scroll wheel, or
// with the arrow keys (there's a real slider underneath for keyboards and
// screen readers).

const SWEEP = 270; // degrees from off to high
const clamp = (v) => Math.min(1, Math.max(0, v));

export function Knob({ value, onChange, onTick, label }) {
  const drag = useRef(null);
  const notch = useRef(Math.round(value * 20));
  const set = (v) => {
    const next = clamp(v);
    const n = Math.round(next * 20);
    if (n !== notch.current) {
      notch.current = n;
      onTick?.();
    }
    onChange(next);
  };
  const angle = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI;
  };
  return (
    <div
      className="sim-knob"
      style={{ '--turn': `${-SWEEP / 2 + value * SWEEP}deg`, '--fill': `${value * SWEEP}deg` }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { at: angle(e), value };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const a = angle(e);
        let delta = a - d.at;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;
        d.at = a;
        d.value = clamp(d.value + delta / SWEEP);
        set(d.value);
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onWheel={(e) => set(value - Math.sign(e.deltaY) * 0.05)}
    >
      <input type="range" min="0" max="1" step="0.05" value={value} aria-label="Burner heat" aria-valuetext={label} onChange={(e) => set(+e.target.value)} />
      <i className="sim-knob-ring" />
      <i className="sim-knob-cap" />
    </div>
  );
}

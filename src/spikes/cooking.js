// Volumes are fractions of the fill line. Water already in flight still counts.
export const CAPACITY = 1.13;
/** Judged once the player says they're done: how far from the line did they stop? */
export function pourMedal(sent, helped) {
  if (helped) return { grade: 'silver', note: 'With help' };
  const off = sent - 1;
  const by = `${Math.max(1, Math.round(Math.abs(off) * 100))}% ${off < 0 ? 'under' : 'over'} the line`;
  if (Math.abs(off) <= 0.02 + 1e-9) return { grade: 'gold', note: 'Right on the line!' };
  if (Math.abs(off) <= 0.06 + 1e-9) return { grade: 'silver', note: `Close: ${by}` };
  return { grade: 'bronze', note: by.charAt(0).toUpperCase() + by.slice(1) };
}

// Integrate signed arcs so scrubbing the same short section cannot finish a lap.
export function stir(ice, x, z) {
  if (Math.hypot(x, z) < 0.13) {
    ice.last = null;
    return;
  }
  const next = Math.atan2(z, x);
  if (ice.last != null) {
    const diff = next - ice.last;
    const arc = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(arc) < 1.45) ice.turn += arc;
  }
  ice.last = next;
  ice.progress = Math.min(1, Math.abs(ice.turn) / (Math.PI * 3));
}

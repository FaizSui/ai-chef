// Volumes are fractions of the fill line. Water already in flight still counts.
export const CAPACITY = 1.13;
export function pourMedal(sent, helped) {
  if (sent < 0.94) return null;
  if (helped) return { grade: 'silver', note: 'With help' };
  if (sent >= 0.98 && sent <= 1.02) return { grade: 'gold', note: 'Right on the line!' };
  if (sent <= 1.06) return { grade: 'silver', note: sent < 1 ? 'Just short' : 'Just over' };
  return { grade: 'bronze', note: 'A little overflow' };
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

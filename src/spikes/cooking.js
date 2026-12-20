// Volumes are fractions of the fill line. Water already in flight still counts.
export const CAPACITY = 1.13;
export function pourMedal(sent, helped) {
  if (sent < 0.94) return null;
  if (helped) return { grade: 'silver', note: 'With help' };
  if (sent >= 0.98 && sent <= 1.02) return { grade: 'gold', note: 'Right on the line!' };
  if (sent <= 1.06) return { grade: 'silver', note: sent < 1 ? 'Just short' : 'Just over' };
  return { grade: 'bronze', note: 'A little overflow' };
}

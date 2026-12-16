import { useEffect, useState } from 'react';

// Saves where a student is in a recipe, in this browser only (no accounts, no server).
const START = { phase: 'cook', step: 0, revealed: false, answer: null, checked: [] };

const load = (id) => {
  try {
    return { ...START, ...JSON.parse(localStorage.getItem(`aichef:${id}`)) };
  } catch {
    return START;
  }
};

export function useProgress(id) {
  const [progress, setProgress] = useState(() => load(id));

  useEffect(() => {
    try {
      localStorage.setItem(`aichef:${id}`, JSON.stringify(progress));
    } catch {
      // Storage can be off (private mode). The recipe still works, it just won't remember.
    }
  }, [id, progress]);

  const update = (changes) => setProgress((p) => ({ ...p, ...changes }));
  const reset = () => setProgress({ ...START, checked: progress.checked });

  return [progress, update, reset];
}

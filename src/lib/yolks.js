import { useSyncExternalStore } from 'react';

// Yolks are AI Chef's stars: three goals per recipe, saved in this browser only.
// Shape: { pancakes: { cooked: true, quiz: true, lab: false } }
const KEY = 'aichef:yolks';
const EVENT = 'aichef:yolks-changed';

const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
};

let cache = read();

const subscribe = (cb) => {
  const refresh = () => {
    cache = read();
    cb();
  };
  window.addEventListener(EVENT, refresh);
  window.addEventListener('storage', refresh); // other tabs
  return () => {
    window.removeEventListener(EVENT, refresh);
    window.removeEventListener('storage', refresh);
  };
};

export const useYolks = () => useSyncExternalStore(subscribe, () => cache);

export function awardYolk(recipeId, goalId) {
  const current = read();
  if (current[recipeId]?.[goalId]) return;
  current[recipeId] = { ...current[recipeId], [goalId]: true };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage off: the yolk still shows until the page is closed.
  }
  cache = current;
  window.dispatchEvent(new Event(EVENT));
}

// Removes every saved yolk and recipe step in this browser.
export function clearAllProgress() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('aichef:'))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    // nothing saved
  }
}

export const earnedFor = (yolks, recipe) => recipe.goals.map((g) => Boolean(yolks[recipe.id]?.[g.id]));

import { useSyncExternalStore } from 'react';
import { scrollToTop } from './useLenis.js';

// Tiny router: the open recipe lives in the URL as ?recipe=<id>.
// Query strings work on GitHub Pages with no server setup.
const subscribe = (cb) => {
  window.addEventListener('popstate', cb);
  return () => window.removeEventListener('popstate', cb);
};
const read = () => new URLSearchParams(window.location.search).get('recipe');

export const useRecipeId = () => useSyncExternalStore(subscribe, read);

export const recipeHref = (id) => (id ? `?recipe=${id}` : './');

export function openRecipe(id) {
  const url = new URL(window.location.href);
  url.hash = '';
  if (id) url.searchParams.set('recipe', id);
  else url.searchParams.delete('recipe');
  window.history.pushState({}, '', url);
  window.dispatchEvent(new PopStateEvent('popstate'));
  scrollToTop();
}

// onClick for <a href={recipeHref(id)}>: keeps ctrl/cmd-click opening a new tab.
export const linkTo = (id) => (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  openRecipe(id);
};

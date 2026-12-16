import { useSyncExternalStore } from 'react';
import { scrollToTop } from './useLenis.js';

// Tiny router. The open page lives in the URL as ?recipe=<id> or ?lab=<id>.
// Query strings work on GitHub Pages with no server setup.
const KINDS = ['recipe', 'lab'];

const subscribe = (cb) => {
  window.addEventListener('popstate', cb);
  return () => window.removeEventListener('popstate', cb);
};

const read = () => {
  const q = new URLSearchParams(window.location.search);
  const kind = KINDS.find((k) => q.get(k));
  return kind ? `${kind}:${q.get(kind)}` : '';
};

export function useRoute() {
  const [kind, id] = useSyncExternalStore(subscribe, read).split(':');
  return { kind: kind || null, id: id || null };
}

export const pageHref = (kind, id) => (kind ? `?${kind}=${id}` : './');

export function openPage(kind, id) {
  const url = new URL(window.location.href);
  url.hash = '';
  url.search = kind ? `?${kind}=${id}` : '';
  window.history.pushState({}, '', url);
  window.dispatchEvent(new PopStateEvent('popstate'));
  scrollToTop();
}

// onClick for <a href={pageHref(kind, id)}>: keeps ctrl/cmd-click opening a new tab.
export const linkTo = (kind, id) => (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  openPage(kind, id);
};

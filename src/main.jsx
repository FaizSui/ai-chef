import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/bricolage-grotesque/standard.css';
import 'lenis/dist/lenis.css';
import './styles.css';
import App from './App.jsx';

// Dev only: add &motion=reduce (or ?motion=reduce) to the URL to test the
// reduced-motion paths without changing system settings. Not in the built site.
if (import.meta.env.DEV) {
  const q = new URLSearchParams(window.location.search).get('motion');
  if (q) sessionStorage.setItem('aichef-dev:motion', q);
  if (sessionStorage.getItem('aichef-dev:motion') === 'reduce') {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      if (!query.includes('prefers-reduced-motion')) return real(query);
      const matches = /:\s*reduce/.test(query);
      return { ...real(query), matches, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} };
    };
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);

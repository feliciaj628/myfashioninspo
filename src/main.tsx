import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Each page's code is a separate file (/assets/*-<hash>.js) fetched after this one. A tab holding an
// older index.html (opened just before a deploy, or restored from the browser's cache) asks for the
// old build's file, which the new deploy no longer has. Reloading picks up the new build. One reload
// a minute at most: if the file is missing for some other reason, the page fails instead of reloading
// forever. sessionStorage is per tab, so other tabs don't count.
const RELOADED_AT_KEY = 'sg-chunk-reload';
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem(RELOADED_AT_KEY)) || 0;
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()));
  // Vite rethrows the import error unless told not to; the page is going away anyway
  event.preventDefault();
  location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

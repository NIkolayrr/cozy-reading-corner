import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { BrowserRouter } from 'react-router';
import '../styles.css';
import '../ambient.css';
import '../reading-timer.css';
import '../bookshelf.css';
import '../reading-challenges.css';
import '../account.css';
import { AccountProvider } from './shared/AccountProvider.tsx';
import { App } from './App.tsx';
import { normalizeSiteUrl } from './routes.ts';

function normalizeLocation() {
  const url = normalizeSiteUrl(new URL(window.location.href));
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
}

normalizeLocation();
// A legacy bookmark opened from the reading room can be a same-document navigation.
window.addEventListener('popstate', normalizeLocation);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <MotionConfig reducedMotion="user"><AccountProvider><App /></AccountProvider></MotionConfig>
    </BrowserRouter>
  </StrictMode>,
);

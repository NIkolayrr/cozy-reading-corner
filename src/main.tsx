import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { HashRouter } from 'react-router';
import '../styles.css';
import '../ambient.css';
import '../reading-timer.css';
import '../bookshelf.css';
import '../reading-challenges.css';
import { App } from './App.tsx';
import { startAnalytics } from './data/analytics.ts';
import { normalizeReadingRoomUrl } from './routes.ts';

const url = normalizeReadingRoomUrl(new URL(window.location.href));
if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);

startAnalytics();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <MotionConfig reducedMotion="user"><App /></MotionConfig>
    </HashRouter>
  </StrictMode>,
);

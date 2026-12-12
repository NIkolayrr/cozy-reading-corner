import { useEffect, useLayoutEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { Bookshelf } from './bookshelf/Bookshelf.tsx';
import { ReadingRoom } from './room/ReadingRoom.tsx';
import { routes } from './routes.ts';
import { enterTransition } from './shared/motion.ts';
import { SiteHeader } from './shared/SiteHeader.tsx';

export function App() {
  const { pathname, hash } = useLocation();
  const reducedMotion = useReducedMotion();
  const isBookshelf = pathname === routes.bookshelf;

  useLayoutEffect(() => {
    document.body.classList.toggle('library-page', isBookshelf);
  }, [isBookshelf]);

  useLayoutEffect(() => {
    const timer = pathname === routes.room && hash === '#reading-timer' ? document.getElementById('reading-timer') : null;
    if (timer) timer.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash]);

  useEffect(() => {
    document.title = isBookshelf ? 'My Bookshelf | Cozy Reading Corner' : 'Cozy Reading Corner | Coming Soon';
  }, [isBookshelf]);

  return (
    <>
      <SiteHeader />
      <motion.div key={pathname} className="route-content"
        initial={reducedMotion ? false : { opacity: 0.45 }} animate={{ opacity: 1 }} transition={enterTransition}>
        <Routes>
          <Route path={routes.room} element={<ReadingRoom />} />
          <Route path={routes.bookshelf} element={<Bookshelf />} />
          <Route path="*" element={<Navigate to={routes.room} replace />} />
        </Routes>
      </motion.div>
    </>
  );
}

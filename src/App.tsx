import { lazy, Suspense, useEffect, useLayoutEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { trackPage } from './data/analytics.ts';
import { ReadingRoom } from './room/ReadingRoom.tsx';
import { routes } from './routes.ts';
import { enterTransition } from './shared/motion.ts';
import { ShelfLoader } from './shared/ShelfLoader.tsx';
import { SiteHeader } from './shared/SiteHeader.tsx';
import { useAccount } from './shared/useLibrary.ts';

const SharedWishlist = lazy(async () => ({ default: (await import('./bookshelf/Wishlist.tsx')).SharedWishlist }));
const SharedShelf = lazy(async () => ({ default: (await import('./bookshelf/SharedShelf.tsx')).SharedShelf }));
const Bookshelf = lazy(async () => ({ default: (await import('./bookshelf/Bookshelf.tsx')).Bookshelf }));

export function App() {
  const { pathname, hash } = useLocation();
  const reducedMotion = useReducedMotion();
  const isBookshelf = pathname === routes.bookshelf || pathname === routes.wishlist || pathname === routes.sharedShelf;
  const { account } = useAccount();
  const checkingAccount = account.state === 'loading';

  useEffect(() => {
    if (!checkingAccount) trackPage(pathname);
  }, [checkingAccount, pathname]);

  useLayoutEffect(() => {
    document.body.classList.toggle('library-page', isBookshelf);
  }, [isBookshelf]);

  useLayoutEffect(() => {
    const timer = pathname === routes.room && hash === '#reading-timer' ? document.getElementById('reading-timer') : null;
    if (timer) timer.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash]);

  useEffect(() => {
    const page = pathname === routes.wishlist ? 'Book Wishlist' : pathname === routes.sharedShelf ? 'Shared Bookshelf'
      : pathname === routes.bookshelf ? 'My Bookshelf' : 'Reading Room';
    document.title = `${page} | Cozy Reading Corner`;
  }, [pathname]);

  return (
    <>
      <SiteHeader />
      <motion.div key={pathname} className="route-content"
        initial={reducedMotion ? false : { opacity: 0.45 }} animate={{ opacity: 1 }} transition={enterTransition}>
        <Routes>
          <Route path={routes.room} element={<ReadingRoom />} />
          <Route path={routes.bookshelf} element={<Suspense fallback={<ShelfLoader />}><Bookshelf /></Suspense>} />
          <Route path={routes.wishlist} element={<Suspense fallback={<ShelfLoader view="wishlist" />}><SharedWishlist /></Suspense>} />
          <Route path={routes.sharedShelf} element={<Suspense fallback={<ShelfLoader view="shared" />}><SharedShelf /></Suspense>} />
          <Route path="*" element={<Navigate to={routes.room} replace />} />
        </Routes>
      </motion.div>
    </>
  );
}

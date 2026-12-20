import { motion, useReducedMotion } from 'motion/react';
import { Link, NavLink } from 'react-router';
import { auth } from '../data/firebase.ts';
import { routes } from '../routes.ts';
import { immediate, layoutTransition } from './motion.ts';
import { useAccount } from './useLibrary.ts';

const links = [
  { to: routes.room, label: 'Reading Room' },
  { to: routes.bookshelf, label: 'My Bookshelf' },
];

export function SiteHeader() {
  const { account, openAccount } = useAccount();
  const reducedMotion = useReducedMotion();

  return (
    <header className="site-header">
      <div className="shell header-inner">
        <Link className="site-brand" to={routes.room}>
          <span className="book-mark" aria-hidden="true"><span className="spark" /></span>
          <span>Cozy Reading Corner</span>
        </Link>
        <nav className="site-nav" aria-label="Main">
          {links.map(({ to, label }) => (
            <NavLink key={to} to={to} end>
              {({ isActive }) => <>
                {isActive && <motion.span className="site-nav-indicator" layoutId="site-nav-indicator" aria-hidden="true"
                  transition={reducedMotion ? immediate : layoutTransition} />}
                {label}
              </>}
            </NavLink>
          ))}
        </nav>
        {auth && (
          <button type="button" className="library-button header-account" aria-haspopup="dialog"
            onClick={openAccount} disabled={account.state === 'loading'}>
            {account.user ? 'Account' : 'Sign in'}
          </button>
        )}
      </div>
    </header>
  );
}

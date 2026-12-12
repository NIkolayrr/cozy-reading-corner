import { motion, useReducedMotion } from 'motion/react';
import { Link, NavLink } from 'react-router';
import { routes } from '../routes.ts';
import { immediate, layoutTransition } from './motion.ts';

const links = [
  { to: routes.room, label: 'Reading Room' },
  { to: routes.bookshelf, label: 'My Bookshelf' },
];

export function SiteHeader() {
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
      </div>
    </header>
  );
}

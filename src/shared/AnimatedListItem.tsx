import { motion, useIsPresent, useReducedMotion, type HTMLMotionProps } from 'motion/react';
import { forwardRef } from 'react';
import { enterTransition, exitTransition, immediate, layoutTransition } from './motion.ts';

// AnimatePresence needs the list item's DOM ref to keep its exit outside the layout.
export const AnimatedListItem = forwardRef<HTMLLIElement, HTMLMotionProps<'li'>>(function AnimatedListItem(props, ref) {
  const isPresent = useIsPresent();
  const reducedMotion = useReducedMotion();

  return (
    <motion.li
      {...props}
      ref={ref}
      inert={!isPresent}
      initial={reducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: reducedMotion ? 1 : 0, transition: reducedMotion ? immediate : exitTransition }}
      transition={reducedMotion ? immediate : { ...enterTransition, layout: layoutTransition }}
    />
  );
});

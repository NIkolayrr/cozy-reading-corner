import type { Transition } from 'motion/react';

export const easeOut = [0.22, 1, 0.36, 1] as const;
export const enterTransition = { duration: 0.24, ease: easeOut } satisfies Transition;
export const exitTransition = { duration: 0.16, ease: 'easeIn' } satisfies Transition;
export const layoutTransition = { type: 'spring', stiffness: 440, damping: 38 } satisfies Transition;
export const immediate = { duration: 0 } satisfies Transition;

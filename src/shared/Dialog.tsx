import { AnimatePresence, motion, useIsPresent, useReducedMotion, type HTMLMotionProps } from 'motion/react';
import { useEffectEvent, useLayoutEffect, useRef } from 'react';
import { enterTransition, exitTransition, immediate } from './motion.ts';

interface AnimatedDialogProps extends Omit<HTMLMotionProps<'dialog'>, 'onCancel' | 'open'> {
  onDismiss: () => void;
  focusOnOpen?: string;
  returnFocus?: () => HTMLElement | null;
  fullScreen?: boolean;
}

export function Dialog({ open, ...props }: AnimatedDialogProps & { open: boolean }) {
  return <AnimatePresence>{open && <AnimatedDialog key="dialog" {...props} />}</AnimatePresence>;
}

function AnimatedDialog({ onDismiss, focusOnOpen, returnFocus, fullScreen, children, ...attributes }: AnimatedDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const isPresent = useIsPresent();
  const reducedMotion = useReducedMotion();
  const focusDialog = useEffectEvent((dialog: HTMLDialogElement) => {
    if (focusOnOpen) dialog.querySelector<HTMLElement>(focusOnOpen)?.focus({ preventScroll: true });
  });
  const restoreFocus = useEffectEvent((opener: Element | null) => {
    const target = returnFocus?.() ?? opener;
    if (target instanceof HTMLElement && target.isConnected) target.focus({ preventScroll: true });
  });

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    focusDialog(dialog);
    return () => {
      dialog.close();
      restoreFocus(opener);
    };
  }, []);

  const enter = fullScreen ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 };
  const settled = fullScreen ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 };

  return (
    <motion.dialog
      {...attributes}
      ref={ref}
      data-dialog-state={isPresent ? 'open' : 'closing'}
      inert={!isPresent}
      initial={reducedMotion ? false : enter}
      animate={settled}
      transition={reducedMotion ? immediate : enterTransition}
      exit={{ ...(reducedMotion ? { opacity: 1 } : enter), transition: reducedMotion ? immediate : exitTransition }}
      onCancel={(event) => { event.preventDefault(); if (isPresent) onDismiss(); }}
    >
      {children}
    </motion.dialog>
  );
}

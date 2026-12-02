import type { Transition, Variants } from 'motion/react';

/**
 * Refined UI motion presets (GPU transform + opacity, 150-380ms).
 * Automatically respects <MotionConfig reducedMotion="user">.
 */
export const M3_SPRING: Transition = {
  type: 'spring',
  stiffness: 400,
  damping: 32,
  mass: 0.85,
};

export const HUB_SOFT_SPRING: Transition = {
  type: 'spring',
  stiffness: 320,
  damping: 30,
  mass: 0.9,
};

export const M3_EMPHASIZED_EASE: Transition = {
  duration: 0.24,
  ease: [0.22, 1, 0.36, 1],
};

export const M3_FAST_EASE: Transition = {
  duration: 0.16,
  ease: [0.22, 1, 0.36, 1],
};

export const screenTransitionVariants: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] } },
  exit: { opacity: 0, y: -4, transition: { duration: 0.14, ease: [0.22, 1, 0.36, 1] } },
};

export const cardStaggerContainer: Variants = {
  initial: {},
  animate: {
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.02,
    },
  },
};

export const cardStaggerItem: Variants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: M3_EMPHASIZED_EASE },
};

export const accordionBodyVariants: Variants = {
  collapsed: { opacity: 0, height: 0, transition: { duration: 0.18, ease: [0.4, 0, 0.2, 1] } },
  open: { opacity: 1, height: 'auto', transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] } },
};

export const popoverVariants: Variants = {
  initial: { opacity: 0, y: 6, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1, transition: M3_FAST_EASE },
  exit: { opacity: 0, y: 4, scale: 0.97, transition: { duration: 0.12 } },
};

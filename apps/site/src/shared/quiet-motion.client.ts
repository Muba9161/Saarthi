import { findAll } from './dom';

/**
 * Stops the endless background movement of a part while it is off the screen,
 * so a simple phone spends nothing on what nobody sees.
 */
export function pauseMotionOffScreen(selector: string): void {
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      target.toggleAttribute('data-resting', !isIntersecting);
    }
  });
  for (const element of findAll(selector)) observer.observe(element);
}

const REDUCED_MOTION_ID = 'brand-reduced-motion';

/**
 * Approximates `prefers-reduced-motion: reduce` for the whole app (the media
 * query itself cannot be switched from a page): animations and transitions
 * finish at once and scrolling jumps.
 */
export function setReducedMotionSimulation(
  on: boolean,
  doc: Document = document
): void {
  const existing = doc.getElementById(REDUCED_MOTION_ID);
  if (!on) {
    existing?.remove();
    return;
  }
  if (existing) return;
  const style = doc.createElement('style');
  style.id = REDUCED_MOTION_ID;
  style.textContent = `*, *::before, *::after {
  animation-duration: 0.01ms !important;
  animation-iteration-count: 1 !important;
  transition-duration: 0.01ms !important;
  scroll-behavior: auto !important;
}`;
  doc.head.append(style);
}

/** Scales every rem-sized text and space, like a larger browser text size (1 resets). */
export function setTextScale(scale: number, doc: Document = document): void {
  const root = doc.documentElement;
  if (Math.abs(scale - 1) < 0.001) {
    root.style.removeProperty('font-size');
    delete root.dataset.brandTextScale;
    return;
  }
  root.style.setProperty('font-size', `${Math.round(scale * 1000) / 10}%`);
  root.dataset.brandTextScale = String(scale);
}

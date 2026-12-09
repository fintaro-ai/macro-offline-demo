/**
 * A short wash of an agent's colour over a place it just wrote (the sheet
 * adapter does the same over cells). It sits under the cursor layer, never
 * takes a pointer event, and is skipped for people who asked for less motion.
 */
import type { Rect } from '../types';

const FLASH_MS = 800;

export function flashRects(rects: readonly Rect[], color: string): void {
  if (typeof document === 'undefined' || rects.length === 0) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const layer = document.querySelector('[data-demo-live-cursors]');
  for (const rect of rects) {
    const wash = document.createElement('span');
    wash.setAttribute('aria-hidden', 'true');
    wash.setAttribute('data-demo-live-flash', '');
    Object.assign(wash.style, {
      position: 'fixed',
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      background: color,
      opacity: '0',
      pointerEvents: 'none',
      borderRadius: '4px',
      zIndex: layer ? getComputedStyle(layer).zIndex : '50',
    });
    if (layer?.parentNode) layer.parentNode.insertBefore(wash, layer);
    else document.body.append(wash);
    if (typeof wash.animate !== 'function') {
      wash.remove();
      continue;
    }
    const animation = wash.animate(
      [{ opacity: 0.5 }, { opacity: 0.22, offset: 0.35 }, { opacity: 0 }],
      { duration: FLASH_MS, easing: 'ease-out' }
    );
    animation.onfinish = () => wash.remove();
    animation.oncancel = () => wash.remove();
  }
}

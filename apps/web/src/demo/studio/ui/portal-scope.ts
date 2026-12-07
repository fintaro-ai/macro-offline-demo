import { createEffect, on, onCleanup, onMount } from 'solid-js';
import type { ThemeMode } from '../engine/types';

/** How long after an interaction inside the scope a new portal counts as its own. */
const ADOPT_WINDOW_MS = 1500;

const ARMING_EVENTS = ['pointerdown', 'pointerover', 'keydown', 'focusin'];

/**
 * Menus, selects, dialogs and tooltips portal to `<body>`, outside a scoped
 * preview, so they would open in the studio's own look. This adopts every
 * portal that appears just after an interaction inside `root` (or inside a
 * portal it already adopted, for submenus) and gives it the scope's theme
 * marker and kit variables, so an overlay opened from the dark board is dark
 * and follows the kit too. The studio and its other overlays stay untouched.
 */
export function scopePortals(options: {
  root: () => HTMLElement | undefined;
  mode: () => ThemeMode;
  style: () => Record<string, string>;
}) {
  const adopted = new Set<HTMLElement>();
  let armedUntil = 0;

  const owns = (target: EventTarget | null) => {
    if (!(target instanceof Node)) return false;
    if (options.root()?.contains(target)) return true;
    for (const node of adopted) if (node.contains(target)) return true;
    return false;
  };

  const paint = (node: HTMLElement) => {
    node.setAttribute('data-theme-light', String(options.mode() === 'light'));
    node.setAttribute('data-studio-live-portal', options.mode());
    for (const [name, value] of Object.entries(options.style())) {
      node.style.setProperty(name, value);
    }
  };

  const arm = (event: Event) => {
    armedUntil = owns(event.target) ? performance.now() + ADOPT_WINDOW_MS : 0;
  };

  onMount(() => {
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.removedNodes) {
          if (node instanceof HTMLElement) adopted.delete(node);
        }
        if (performance.now() > armedUntil) continue;
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          adopted.add(node);
          paint(node);
        }
      }
    });
    observer.observe(document.body, { childList: true });
    for (const type of ARMING_EVENTS) {
      document.addEventListener(type, arm, true);
    }
    onCleanup(() => {
      observer.disconnect();
      for (const type of ARMING_EVENTS) {
        document.removeEventListener(type, arm, true);
      }
      adopted.clear();
    });
  });

  // A kit edit while a menu is open restyles the menu too.
  createEffect(
    on(
      () => [options.mode(), options.style()] as const,
      () => {
        for (const node of adopted) paint(node);
      },
      { defer: true }
    )
  );
}

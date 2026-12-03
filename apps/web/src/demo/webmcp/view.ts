/**
 * What the page shows right now, read from the document: the route (the
 * demo routes in the hash), the title, the interface language, the theme
 * and the applied brand.
 */
import { brandAppName } from '../studio/engine/identity';
import type { CurrentView } from './read-tools';

const PRODUCT_NAME = 'Macro';

export function readCurrentView(
  liveAgent: CurrentView['liveAgent']
): CurrentView {
  const root = document.documentElement;
  return {
    route: location.hash.replace(/^#/, '') || '/',
    title: document.title,
    interfaceLanguage: root.lang || navigator.language,
    theme: root.dataset.themeLight === 'false' ? 'dark' : 'light',
    brand: brandAppName() ?? PRODUCT_NAME,
    liveAgent,
  };
}

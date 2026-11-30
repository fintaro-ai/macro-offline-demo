/**
 * Renders the local AI section into any element, outside the demo controls:
 * for a page that has no demo shell (a packaged kiosk build) and for tests
 * against the dev server (`import('/src/demo/ai/ui/mount.tsx')`).
 */
import { render } from 'solid-js/web';
import { LocalAiSection } from './local-ai-section';

export function mountLocalAiSection(
  element: HTMLElement,
  options: { compact?: boolean } = {}
): () => void {
  return render(() => <LocalAiSection compact={options.compact} />, element);
}

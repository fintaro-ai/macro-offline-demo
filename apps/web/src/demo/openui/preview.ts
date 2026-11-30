import { createOpenUIController } from '../../features/openui/runtime/controller';
import type { DemoLocale } from '../store/types';
import { demoOpenUISource } from './fixture';

/** Both the demo route and the offline file use this same SDK mount. */
export function mountDemoOpenUI(
  host: HTMLElement,
  locale: DemoLocale,
  source = demoOpenUISource(locale),
  identityKey = 'alpenblick:openui-preview:' + locale
) {
  const target = document.createElement('div');
  target.id = 'openui-demo-' + crypto.randomUUID();
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  host.replaceChildren(status, target);
  const controller = createOpenUIController(target);
  const german = locale === 'de';
  const ready = controller.update({
    source,
    identityKey,
    mode: 'light',
    onStatusChange(next) {
      host.dataset.openuiStatus = next.kind;
      host.setAttribute('aria-busy', String(next.kind === 'loading'));
      status.hidden = next.kind === 'ready';
      if (next.kind === 'loading') {
        status.textContent = german
          ? 'Vorschau wird geladen …'
          : 'Loading preview…';
      } else if (next.kind !== 'ready') {
        status.textContent = german
          ? 'Vorschau nicht verfügbar.'
          : 'Preview unavailable.';
      }
    },
  });
  return { ready, dispose: controller.dispose };
}

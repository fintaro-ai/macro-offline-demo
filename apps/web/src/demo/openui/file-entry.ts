import { mountDemoWorkspace } from './workspace';

const host = document.getElementById('preview');
if (!host) throw new Error('OpenUI preview container missing');
const locale =
  new URL(location.href).searchParams.get('demo-locale') === 'en' ? 'en' : 'de';
document.documentElement.lang = locale;
const preview = mountDemoWorkspace(host, locale, true);
await preview.ready;
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) preview.dispose();
});

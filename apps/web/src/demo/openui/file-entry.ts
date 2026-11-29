import { mountDemoOpenUI } from './preview';

const host = document.getElementById('preview');
if (!host) throw new Error('OpenUI preview container missing');
const locale =
  new URL(location.href).searchParams.get('demo-locale') === 'en' ? 'en' : 'de';
document.documentElement.lang = locale;
const preview = mountDemoOpenUI(host, locale);
await preview.ready;
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) preview.dispose();
});

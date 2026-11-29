import { fireAndForget } from '@core/util/fireAndForget';
import { onCleanup, onMount } from 'solid-js';
import { readDemoMeta } from '../store/meta';
import { mountDemoWorkspace } from './workspace';

export function OpenUIPreviewRouteView() {
  let host: HTMLDivElement | undefined;
  onMount(() => {
    if (!host) return;
    const preview = mountDemoWorkspace(host, readDemoMeta().locale);
    fireAndForget(preview.ready, 'demo OpenUI preview');
    onCleanup(preview.dispose);
  });
  return (
    <div ref={host} class="mx-auto h-full w-full max-w-4xl overflow-auto p-6" />
  );
}

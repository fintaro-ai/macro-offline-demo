/**
 * "Zusammen live" on the page, once a link or an entry point wants it
 * (`request.ts`): connects the transport, answers each request once, and
 * renders the dialog, the phone island and the peer's pointer. The desktop
 * rail button renders from the rail (`rail-button.tsx`).
 */
import { createEffect, on, onMount } from 'solid-js';
import { liveTogether } from './bridge';
import { LiveTogetherDialog } from './dialog';
import { LiveTogetherIsland } from './mobile-island';
import { LivePointerLayer } from './pointer-layer';
import { liveTogetherRequest } from './request';

export default function LiveTogetherMount() {
  const live = liveTogether;
  onMount(() => live.connect());
  createEffect(
    on(
      () => liveTogetherRequest()?.at,
      (at) => {
        const request = liveTogetherRequest();
        if (at === undefined || !request) return;
        live.openDialog(request.screen);
      }
    )
  );
  return (
    <>
      <LiveTogetherDialog live={live} />
      <LiveTogetherIsland live={live} />
      <LivePointerLayer live={live} />
    </>
  );
}

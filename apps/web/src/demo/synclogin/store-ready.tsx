import { createResource, type ParentProps, Show } from 'solid-js';
import { getDemoStore } from '../store/current';

/** Mounts what reads the demo's world once it has loaded (a page opened directly). */
export function StoreReady(props: ParentProps) {
  const [ready] = createResource(async () => {
    await getDemoStore().ready;
    return true;
  });
  return <Show when={ready()}>{props.children}</Show>;
}

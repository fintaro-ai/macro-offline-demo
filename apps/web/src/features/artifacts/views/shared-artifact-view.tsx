import { dismissBootShell } from '@app/components/app/boot-shell';
import {
  adoptStoredInterfaceLanguage,
  followStoredInterfaceLanguage,
} from '@app/demo/variants/page-language';
import { interfaceLanguageReady } from '@app/lib/i18n';
import { useRouteParams } from '@app/lib/split-router';
import { fireAndForget } from '@core/util/fireAndForget';
import { Title } from '@solidjs/meta';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { SharedArtifactPage } from '../components/shared-artifact-page';
import { useSharedArtifactView } from '../queries/shared-artifact';
import { sharedArtifactRoute } from '../route';

/** How long the page waits for the messages of a language it switched to. */
const LANGUAGE_WAIT_MS = 600;

/**
 * The route view of `#/shared/<documentId>`. The page sits outside the app
 * shell, so it takes the stored interface language itself (as the demo's other
 * stand-alone pages do) and hands off from the boot shell once it can draw.
 * The browser tab is named after the page once it has loaded.
 */
export function SharedArtifactRouteView() {
  const params = useRouteParams(sharedArtifactRoute);
  const view = useSharedArtifactView(() => params.documentId ?? '');
  const switched = adoptStoredInterfaceLanguage();
  const [languageReady, setLanguageReady] = createSignal(!switched);

  onMount(() => {
    onCleanup(followStoredInterfaceLanguage());
    if (!switched) {
      dismissBootShell();
      return;
    }
    let live = true;
    onCleanup(() => {
      live = false;
    });
    const showOnceLoaded = async () => {
      await interfaceLanguageReady(LANGUAGE_WAIT_MS);
      if (!live) return;
      setLanguageReady(true);
      dismissBootShell();
    };
    fireAndForget(showOnceLoaded(), 'shared-artifact-language');
  });

  const readyName = () => {
    const current = view();
    return current.t === 'ready' ? current.name : undefined;
  };

  return (
    <Show when={languageReady()}>
      <Show when={readyName()}>{(name) => <Title>{name()}</Title>}</Show>
      <SharedArtifactPage view={view()} />
    </Show>
  );
}

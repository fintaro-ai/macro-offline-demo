/**
 * The route view of `#/variants/<variant>`: picks the variant's shell
 * (`shells.ts`) and draws it with `<Dynamic>` instead of the app shell; a
 * new variant needs no change here. Without `?demo-tools` and without a
 * `?demo-ui=<variant>` link, with the part hidden, or for an unknown variant
 * it goes to `/home`, so the normal demo never shows a variant.
 *
 * The page follows the stored interface language (`page-language.ts`); when it
 * has to switch on opening, the boot shell stays up until the new messages
 * have loaded (at most `LANGUAGE_WAIT_MS`), so the kit never paints in English
 * first.
 */
import { dismissBootShell } from '@app/components/app/boot-shell';
import { interfaceLanguageReady } from '@app/lib/i18n';
import { useRouteParams } from '@app/lib/split-router';
import { fireAndForget } from '@core/util/fireAndForget';
import { Navigate, useNavigate } from '@solidjs/router';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { variantsAvailable } from './access';
import {
  adoptStoredInterfaceLanguage,
  followStoredInterfaceLanguage,
} from './page-language';
import { isVariant } from './registry';
import { variantRoute } from './route';
import { shellOf } from './shells';

/** How long the page waits for the messages of a language it switched to. */
export const LANGUAGE_WAIT_MS = 600;

export function VariantRouteView() {
  const params = useRouteParams(variantRoute);
  const navigate = useNavigate();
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
    fireAndForget(showOnceLoaded(), 'demo-variant-language');
  });
  const shown = () =>
    isVariant(params.variant) && variantsAvailable(params.variant);
  // Keyed by the entry: two variants of one kit never share a mounted shell.
  const shell = () => (shown() ? shellOf(params.variant) : undefined);
  return (
    <Show when={languageReady()}>
      <Show when={shell()} keyed fallback={<Navigate href="/home" />}>
        {(entry) => (
          <Dynamic
            component={entry.component}
            variant={params.variant ?? ''}
            kit={entry.kit}
            layout={entry.layout}
            onExit={() => navigate('/home')}
          />
        )}
      </Show>
    </Show>
  );
}

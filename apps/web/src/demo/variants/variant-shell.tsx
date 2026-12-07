/**
 * The route view of `#/variants/<variant>`: picks the variant and draws it
 * instead of the app shell. Without `?demo-tools` and without a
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
import {
  createSignal,
  Match,
  onCleanup,
  onMount,
  Show,
  Switch,
} from 'solid-js';
import { variantsAvailable } from './access';
import {
  adoptStoredInterfaceLanguage,
  followStoredInterfaceLanguage,
} from './page-language';
import { isVariant } from './registry';
import { variantRoute } from './route';
import { WarmthunderShell } from './warmthunder/shell';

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
  return (
    <Show when={languageReady()}>
      <Switch fallback={<Navigate href="/home" />}>
        <Match when={shown() && params.variant === 'warmthunder'}>
          <WarmthunderShell onExit={() => navigate('/home')} />
        </Match>
      </Switch>
    </Show>
  );
}

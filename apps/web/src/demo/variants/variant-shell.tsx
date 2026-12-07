/**
 * The route view of `#/variants/<variant>`: picks the variant and draws it
 * instead of the app shell. Without `?demo-tools` and without a
 * `?demo-ui=<variant>` link, with the part hidden, or for an unknown variant
 * it goes to `/home`, so the normal demo never shows a variant.
 */
import { dismissBootShell } from '@app/components/app/boot-shell';
import { useRouteParams } from '@app/lib/split-router';
import { Navigate, useNavigate } from '@solidjs/router';
import { Match, onMount, Switch } from 'solid-js';
import { variantsAvailable } from './access';
import { isVariant } from './registry';
import { variantRoute } from './route';
import { WarmthunderShell } from './warmthunder/shell';

export function VariantRouteView() {
  const params = useRouteParams(variantRoute);
  const navigate = useNavigate();
  onMount(dismissBootShell);
  const shown = () =>
    isVariant(params.variant) && variantsAvailable(params.variant);
  return (
    <Switch fallback={<Navigate href="/home" />}>
      <Match when={shown() && params.variant === 'warmthunder'}>
        <WarmthunderShell onExit={() => navigate('/home')} />
      </Match>
    </Switch>
  );
}

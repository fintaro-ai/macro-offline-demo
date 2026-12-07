// The applied kit's wordmark beside the single sidebar's collapse button
// (`components/app/sidebar-next/single-sidebar.tsx`). Renders nothing while
// the app is Original Macro, so the plain demo's sidebar stays Macro's.
import { navigateToSidebarView } from '@components/app/app-sidebar/sidebar';
import { useSplitLayout } from '@components/app/split-layout/layout';
import { Button } from '@ui';
import { Show } from 'solid-js';
import { BrandWordmark } from './engine/brand-mark';
import { appliedIdentity } from './engine/identity';

/**
 * The kit's wordmark file (its inverted file in dark mode), else its name in
 * the heading font; a click opens Home, as a product logo does.
 */
export default function SidebarBrand() {
  const layout = useSplitLayout();
  const openHome = (event: MouseEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    navigateToSidebarView({
      viewId: 'home',
      shiftKey: event.shiftKey,
      openWithSplit: layout.openWithSplit,
      referredFrom: 'sidebar',
    });
  };
  return (
    <Show when={appliedIdentity()}>
      {(brand) => (
        <Button
          variant="ghost"
          size="md"
          aria-label={brand().appName}
          tooltip={{ content: brand().appName }}
          data-brand-keep
          data-ui="sidebar-brand"
          class="ml-1 min-w-0"
          onClick={openHome}
        >
          <span aria-hidden="true" class="flex min-w-0 items-center text-ink">
            <BrandWordmark class="h-5 w-auto max-w-36 shrink-0 text-base leading-none" />
          </span>
        </Button>
      )}
    </Show>
  );
}

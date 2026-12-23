// The single sidebar's header row (`components/app/sidebar-next/single-sidebar.tsx`)
// in a Branding Studio kit. Under Original Macro it renders the app's own
// header (`children`), so the plain demo's sidebar stays Macro's. With a kit
// applied, the logo variant (`engine/logo-request.ts`) picks the treatment:
// `workspace` (default) a 56px workspace header, the wordmark's left edge at
// the left edge of the nav icons and on the pane titles' line, the collapse
// button shown on hover or focus; `classic` the wordmark beside the collapse
// button.

import { t } from '@app/lib/i18n';
import { navigateToSidebarView } from '@components/app/app-sidebar/sidebar';
import { useSplitLayout } from '@components/app/split-layout/layout';
import SidebarIcon from '@icon/system/regular/sidebar-simple.svg';
import { Button } from '@ui';
import { type JSX, Match, Switch } from 'solid-js';
import { BrandWordmark } from './engine/brand-mark';
import { type AppliedIdentity, appliedIdentity } from './engine/identity';
import { demoLogoVariant } from './engine/logo-variant';

type HeaderProps = {
  onCollapse: () => void;
  /** The app's own header, shown while no kit is applied. */
  children: JSX.Element;
};

/** A click on the logo opens Home, as a product logo does. */
function useOpenHome(): (event: MouseEvent) => void {
  const layout = useSplitLayout();
  return (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    navigateToSidebarView({
      viewId: 'home',
      shiftKey: event.shiftKey,
      openWithSplit: layout.openWithSplit,
      referredFrom: 'sidebar',
    });
  };
}

/** The kit's wordmark file (its inverted file in dark mode), else its name in the heading font. */
function BrandButton(props: {
  brand: AppliedIdentity;
  class: string;
  markClass: string;
}) {
  const openHome = useOpenHome();
  return (
    <Button
      variant="ghost"
      size="md"
      aria-label={props.brand.appName}
      tooltip={{ content: props.brand.appName }}
      data-brand-keep
      data-ui="sidebar-brand"
      class={props.class}
      onClick={openHome}
    >
      <span aria-hidden="true" class="flex min-w-0 items-center text-ink">
        <BrandWordmark class={props.markClass} />
      </span>
    </Button>
  );
}

function CollapseButton(props: { onCollapse: () => void; class?: string }) {
  return (
    <Button
      variant="ghost"
      size="icon-md"
      aria-label={t('nav.collapseSidebar')}
      tooltip={{ content: t('nav.collapseSidebar') }}
      class={props.class}
      onClick={() => props.onCollapse()}
    >
      <SidebarIcon class="size-4" />
    </Button>
  );
}

/** `workspace`: the wordmark leads the sidebar, level with the pane titles. */
function WorkspaceHeader(props: {
  brand: AppliedIdentity;
  onCollapse: () => void;
}) {
  return (
    <div
      data-ui="sidebar-brand-header"
      data-logo-variant="workspace"
      class="flex h-14 shrink-0 items-center px-(--sidebar-gutter) pt-1.5"
    >
      {/* The rows below centre a 16px icon in a 20px slot, and the icons'
          strokes start 1 to 3px inside it: this padding puts the lettering
          at 19.5px, among them. */}
      <BrandButton
        brand={props.brand}
        class="min-w-0 px-[10.5px]"
        markClass="h-[22px] w-auto max-w-[140px] shrink-0 text-lg leading-none"
      />
      {/* Hidden until the sidebar is hovered or the button has keyboard
          focus; touch screens, which cannot hover, always show it. */}
      <CollapseButton
        onCollapse={props.onCollapse}
        class="ml-auto opacity-0 transition-opacity duration-120 focus-visible:opacity-100 motion-reduce:transition-none touch:opacity-100 [[data-ui=single-sidebar]:hover_&]:opacity-100"
      />
    </div>
  );
}

/** `classic`: Macro's header row with the wordmark beside the collapse button. */
function ClassicHeader(props: {
  brand: AppliedIdentity;
  onCollapse: () => void;
}) {
  return (
    <div
      data-ui="sidebar-brand-header"
      data-logo-variant="classic"
      class="flex h-10 shrink-0 items-center px-(--sidebar-gutter) pt-1"
    >
      <CollapseButton onCollapse={props.onCollapse} />
      <BrandButton
        brand={props.brand}
        class="ml-1 min-w-0"
        markClass="h-5 w-auto max-w-36 shrink-0 text-base leading-none"
      />
    </div>
  );
}

export default function SidebarBrandHeader(props: HeaderProps) {
  return (
    <Switch fallback={props.children}>
      <Match when={appliedIdentity()}>
        {(brand) => (
          <Switch>
            <Match when={demoLogoVariant() === 'classic'}>
              <ClassicHeader brand={brand()} onCollapse={props.onCollapse} />
            </Match>
            <Match when={demoLogoVariant() === 'workspace'}>
              <WorkspaceHeader brand={brand()} onCollapse={props.onCollapse} />
            </Match>
          </Switch>
        )}
      </Match>
    </Switch>
  );
}

import { useViewShell, ViewSidebar } from '@app/components/view-shell';
import { t } from '@app/lib/i18n';
import { pressHandlers } from '@ui';
import { For } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { SECTION_GROUPS, type SectionId } from '../section-list';

/** The studio's sections, grouped, laid out like every other view's sidebar. */
export function StudioSidebar(props: {
  active: SectionId;
  onSelect: (section: SectionId) => void;
}) {
  const shell = useViewShell();
  // A narrow pane shows the sidebar over the section: choosing one closes it.
  const choose = (section: SectionId) => {
    props.onSelect(section);
    if (shell.aside.isOverlay()) shell.aside.collapse();
  };
  return (
    <ViewSidebar.Root
      reorderId="branding-studio"
      aria-label={t('brandingStudio.navigation')}
    >
      <ViewSidebar.Header>
        <div class="flex min-w-0 items-center gap-1">
          <ViewSidebar.CloseButton class="shrink-0" />
          <ViewSidebar.Title>{t('brandingStudio.title')}</ViewSidebar.Title>
        </div>
      </ViewSidebar.Header>
      <ViewSidebar.Content>
        <For each={SECTION_GROUPS}>
          {(group) => (
            <ViewSidebar.Section
              id={group.id}
              label={group.label}
              class="flex min-w-0 flex-col gap-0.5"
            >
              <ViewSidebar.SectionHeader>
                <h2 class="flex h-7 min-w-0 items-center px-(--sidebar-item-inset) text-xs font-medium text-ink/50">
                  <span class="truncate">{group.label}</span>
                </h2>
              </ViewSidebar.SectionHeader>
              <ViewSidebar.Nav aria-label={group.label}>
                <For each={group.sections}>
                  {(section) => (
                    <ViewSidebar.Item
                      active={props.active === section.id}
                      class="text-ink"
                      data-studio-section={section.id}
                      {...pressHandlers(() => choose(section.id))}
                    >
                      <ViewSidebar.Icon>
                        <Dynamic component={section.icon} class="size-4" />
                      </ViewSidebar.Icon>
                      <span class="truncate">{section.label}</span>
                    </ViewSidebar.Item>
                  )}
                </For>
              </ViewSidebar.Nav>
            </ViewSidebar.Section>
          )}
        </For>
      </ViewSidebar.Content>
    </ViewSidebar.Root>
  );
}

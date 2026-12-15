import { t } from '@app/lib/i18n';
import { For, Show } from 'solid-js';
import { NavIcon } from '../../components/nav-icon';
import { activeItem, type NavItem } from '../../core/nav';
import { navLabel } from './labels';

/** The sidebar's list of entries (IT and HR; employees get mini desktops). */
export function NavLinks(props: {
  items: NavItem[];
  page: string | undefined;
  onOpen: (page: string) => void;
}) {
  const active = () => activeItem(props.items, props.page);
  return (
    <nav
      aria-label={t('workspaceShell.navigation')}
      data-ws-nav-links
      class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3"
    >
      <For each={props.items}>
        {(item) => (
          <div
            classList={{
              'mt-4 border-t border-ws-line pt-4': item.section !== undefined,
            }}
          >
            <Show when={item.section}>
              <div class="ws-eyebrow mb-1.5 px-3.5">
                {t('workspaceShell.sectionMyWorkplace')}
              </div>
            </Show>
            <button
              type="button"
              onClick={() => props.onOpen(item.page)}
              aria-current={active() === item.page ? 'page' : undefined}
              class="flex w-full items-center gap-2.5 whitespace-nowrap rounded-full px-3.5 py-2.5 text-left text-sm transition"
              classList={{
                'bg-ws-glass-strong font-semibold text-ws-ink shadow-[0_2px_10px_rgba(31,38,60,.10)]':
                  active() === item.page,
                'text-ws-muted hover:bg-ws-glass-hi hover:text-ws-ink':
                  active() !== item.page,
              }}
            >
              <NavIcon name={item.icon} size={17} />
              {navLabel(item.label)}
            </button>
          </div>
        )}
      </For>
    </nav>
  );
}

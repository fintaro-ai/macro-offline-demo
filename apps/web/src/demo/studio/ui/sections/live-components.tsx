import { DemoPreview } from '@app/features/ui-gallery/components/DemoPreview';
import type { ComponentDoc, DocDemo } from '@app/features/ui-gallery/types';
import { t } from '@app/lib/i18n';
import BadgeDoc from '@ui/components/Badge.docs';
import ButtonDoc from '@ui/components/Button.docs';
import CardDoc from '@ui/components/Card.docs';
import CheckboxDoc from '@ui/components/Checkbox.docs';
import DialogDoc from '@ui/components/Dialog.docs';
import DropdownDoc from '@ui/components/Dropdown.docs';
import InputDoc from '@ui/components/Input.docs';
import RadioGroupDoc from '@ui/components/RadioGroup.docs';
import SelectDoc from '@ui/components/Select.docs';
import TabsDoc from '@ui/components/Tabs.docs';
import ToastDoc from '@ui/components/Toast.docs';
import ToggleSwitchDoc from '@ui/components/ToggleSwitch.docs';
import { ErrorBoundary, For } from 'solid-js';
import type { BrandKit, ThemeMode } from '../../engine/types';
import { StudioPage } from '../components/studio-page';
import { useStudioUi } from '../context';
import { modeLabel } from '../labels';
import { scopePortals } from '../portal-scope';
import { scopedKitStyle } from '../scoped-kit';
import { sectionById } from '../section-list';

/**
 * One group of the live board: a page of the app's component gallery
 * (`/app/component/ui`) and which of its examples to show. The examples are
 * the gallery's own, so the board shows exactly what the gallery does.
 */
export type LivePage = {
  id: string;
  readonly label: string;
  doc: ComponentDoc;
  demoIds: readonly string[];
};

export const LIVE_PAGES: readonly LivePage[] = [
  {
    id: 'buttons',
    get label() {
      return t('brandingStudio.livePageButtons');
    },
    doc: ButtonDoc,
    demoIds: ['variants', 'sizes', 'states', 'group'],
  },
  {
    id: 'inputs',
    get label() {
      return t('brandingStudio.livePageInputs');
    },
    doc: InputDoc,
    demoIds: ['basic', 'sizes', 'variants'],
  },
  {
    id: 'selects',
    get label() {
      return t('brandingStudio.livePageSelects');
    },
    doc: SelectDoc,
    demoIds: ['basic', 'rich-items', 'disabled'],
  },
  {
    id: 'menus',
    get label() {
      return t('brandingStudio.livePageMenus');
    },
    doc: DropdownDoc,
    demoIds: ['copy', 'multiselect'],
  },
  {
    id: 'toggles',
    get label() {
      return t('brandingStudio.livePageToggles');
    },
    doc: ToggleSwitchDoc,
    demoIds: ['basic', 'sizes', 'disabled'],
  },
  {
    id: 'checkboxes',
    get label() {
      return t('brandingStudio.livePageCheckboxes');
    },
    doc: CheckboxDoc,
    demoIds: ['basic', 'states', 'sizes'],
  },
  {
    id: 'radios',
    get label() {
      return t('brandingStudio.livePageRadios');
    },
    doc: RadioGroupDoc,
    demoIds: ['basic', 'horizontal'],
  },
  {
    id: 'tabs',
    get label() {
      return t('brandingStudio.livePageTabs');
    },
    doc: TabsDoc,
    demoIds: ['view', 'choices', 'counts', 'sizes'],
  },
  {
    id: 'cards',
    get label() {
      return t('brandingStudio.livePageCards');
    },
    doc: CardDoc,
    demoIds: ['canonical', 'raised'],
  },
  {
    id: 'badges',
    get label() {
      return t('brandingStudio.livePageBadges');
    },
    doc: BadgeDoc,
    demoIds: ['variants', 'sizes', 'counts'],
  },
  {
    id: 'toasts',
    get label() {
      return t('brandingStudio.livePageToasts');
    },
    doc: ToastDoc,
    demoIds: ['notifications', 'actions'],
  },
  {
    id: 'dialogs',
    get label() {
      return t('brandingStudio.livePageDialogs');
    },
    doc: DialogDoc,
    demoIds: ['pinned-actions'],
  },
];

/** The page's chosen examples, in the order listed; ids the gallery dropped are skipped. */
export function liveDemos(page: LivePage): DocDemo[] {
  return page.demoIds.flatMap((id) => {
    const demo = page.doc.demos.find((candidate) => candidate.id === id);
    return demo ? [demo] : [];
  });
}

/**
 * One appearance of the kit around the gallery's examples. The style is
 * scoped to this element (and to the overlays it opens), so the studio
 * around it keeps its own look.
 */
function LiveBoard(props: { kit: BrandKit; mode: ThemeMode; page: LivePage }) {
  let root: HTMLDivElement | undefined;
  const style = () => scopedKitStyle(props.kit, props.mode);
  scopePortals({ root: () => root, mode: () => props.mode, style });
  return (
    <div
      ref={root}
      role="group"
      aria-label={`${props.page.label} · ${modeLabel(props.mode)}`}
      data-live-mode={props.mode}
      data-theme-light={String(props.mode === 'light')}
      style={style()}
      class="flex min-w-0 flex-col gap-3 rounded-xl border border-edge-muted bg-page p-3 text-ink"
    >
      <span class="text-xs font-medium uppercase tracking-wide text-ink-muted">
        {modeLabel(props.mode)}
      </span>
      <For each={liveDemos(props.page)}>
        {(demo) => (
          <ErrorBoundary
            fallback={
              <p class="text-sm text-ink-muted">
                {t('brandingStudio.liveDemoFailed')}
              </p>
            }
          >
            <DemoPreview depth={demo.depth} fill={demo.fill}>
              {demo.render()}
            </DemoPreview>
          </ErrorBoundary>
        )}
      </For>
    </div>
  );
}

/** Every live page in `kit`, light and dark side by side. */
export function LiveComponentBoards(props: { kit: BrandKit }) {
  return (
    <div class="flex flex-col gap-8">
      <For each={LIVE_PAGES}>
        {(page) => (
          <section
            aria-label={page.label}
            data-live-page={page.id}
            class="flex flex-col gap-3"
          >
            <h2 class="text-sm font-medium text-ink">{page.label}</h2>
            <div class="grid gap-4 @[880px]/studio:grid-cols-2">
              <LiveBoard kit={props.kit} mode="light" page={page} />
              <LiveBoard kit={props.kit} mode="dark" page={page} />
            </div>
          </section>
        )}
      </For>
    </div>
  );
}

/**
 * The app's real component gallery, usable, in the kit being edited: every
 * button variant and size, fields, selects, menus, switches, tabs, cards,
 * badges, toasts and dialogs, light and dark side by side.
 */
export default function LiveComponentsSection() {
  const ui = useStudioUi();
  const section = sectionById('live');
  return (
    <StudioPage title={section.label} description={section.description}>
      <LiveComponentBoards kit={ui.kit()} />
    </StudioPage>
  );
}

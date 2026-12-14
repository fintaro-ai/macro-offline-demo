import { t } from '@app/lib/i18n';
import DotsIcon from '@icon/system/regular/dots-three.svg';
import { Badge, Button, cn, Dropdown, Tooltip } from '@ui';
import { type JSX, Show } from 'solid-js';
import { ViewListRow } from '../../../gallery/view-list';
import { fontFamilyValue } from '../../engine';
import type { BrandKit, ThemeMode } from '../../engine/types';
import { localized, statusLabel } from '../kit-text';
import { KitMark } from './kit-logo';

/** A thumbnail of the app in a kit's colors and fonts. */
export function MiniApp(props: { kit: BrandKit; mode: ThemeMode }) {
  const theme = () => props.kit.themes[props.mode];
  return (
    <div
      aria-hidden="true"
      class="flex h-full min-w-0 flex-1 flex-col gap-1.5 p-2.5"
      style={{
        background: theme().background,
        color: theme().text,
        'font-family': fontFamilyValue(props.kit.typography.body),
      }}
    >
      <div class="flex min-w-0 items-center gap-1.5">
        <span class="flex size-4 shrink-0" style={{ color: theme().primary }}>
          <KitMark kit={props.kit} class="size-4" />
        </span>
        <span
          class="truncate text-xs"
          style={{
            'font-family': fontFamilyValue(props.kit.typography.heading),
            'font-weight': props.kit.typography.headingWeight ?? 600,
          }}
        >
          {props.kit.appName}
        </span>
      </div>
      <div
        class="flex flex-1 flex-col gap-1 rounded-md p-1.5"
        style={{
          background: theme().surface,
          'border-radius': `${Math.min(props.kit.shape.radius, 10)}px`,
          border: `1px solid ${theme().border}`,
        }}
      >
        <span
          class="h-1.5 w-3/4 rounded-full"
          style={{ background: theme().text, opacity: 0.7 }}
        />
        <span
          class="h-1.5 w-1/2 rounded-full"
          style={{ background: theme().textMuted, opacity: 0.6 }}
        />
        <span class="mt-auto flex items-center gap-1">
          <span
            class="h-3 w-8 rounded-full"
            style={{ background: theme().primary }}
          />
          <span
            class="size-3 rounded-full"
            style={{ background: theme().accent }}
          />
          <span
            class="size-3 rounded-full"
            style={{ background: theme().success }}
          />
        </span>
      </div>
    </div>
  );
}

type KitEntryProps = {
  kit: BrandKit;
  active: boolean;
  edited?: boolean;
  onApply: () => void;
  menu?: JSX.Element;
};

/** The kit's status, and Edited when the viewer changed a preset. */
function KitBadges(props: KitEntryProps) {
  return (
    <>
      <Badge
        size="xs"
        variant={props.kit.status === 'approved' ? 'success' : 'outline'}
      >
        {statusLabel(props.kit.status)}
      </Badge>
      <Show when={props.edited}>
        <Badge size="xs" variant="accent">
          {t('brandingStudio.edited')}
        </Badge>
      </Show>
    </>
  );
}

/** Apply, or Active for the kit on screen. */
function KitApply(props: KitEntryProps) {
  return (
    <Show
      when={!props.active}
      fallback={
        <Badge size="xs" variant="accent">
          {t('brandingStudio.active')}
        </Badge>
      }
    >
      <Button
        size="xs"
        variant="secondary"
        aria-label={t('brandingStudio.applyBrand', {
          name: props.kit.name,
        })}
        onClick={() => props.onApply()}
      >
        {t('brandingStudio.apply')}
      </Button>
    </Show>
  );
}

/**
 * One brand in the gallery: light and dark thumbnails, its name and status,
 * and Apply (or Active). `menu` adds the card's More actions.
 */
export function KitCard(props: KitEntryProps) {
  const note = () => localized(props.kit.statusNote);
  return (
    <article
      aria-label={props.kit.name}
      data-kit-id={props.kit.id}
      data-brand-keep
      class={cn(
        'flex min-w-0 flex-col overflow-hidden rounded-xl border bg-panel',
        props.active ? 'border-accent ring-1 ring-accent' : 'border-edge-muted'
      )}
    >
      <div class="flex h-24 w-full">
        <MiniApp kit={props.kit} mode="light" />
        <MiniApp kit={props.kit} mode="dark" />
      </div>
      <div class="flex min-w-0 flex-col gap-1.5 p-3">
        <div class="flex min-w-0 items-start justify-between gap-2">
          <div class="flex min-w-0 flex-col">
            <Tooltip label={props.kit.name} as="span" class="min-w-0">
              <h3 class="truncate text-sm font-medium text-ink">
                {props.kit.name}
              </h3>
            </Tooltip>
            <Show when={note()}>
              <p class="text-xs text-ink-muted">{note()}</p>
            </Show>
          </div>
          <Show when={props.menu}>{props.menu}</Show>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <KitBadges {...props} />
          <span class="ml-auto">
            <KitApply {...props} />
          </span>
        </div>
      </div>
    </article>
  );
}

/**
 * One brand as a row of the gallery's list: the card's light and dark
 * thumbnails at half size, the name with its status, the status note, then
 * Apply (or Active) and the card's More actions.
 */
export function KitRow(props: KitEntryProps) {
  return (
    <ViewListRow
      attrs={{ 'data-kit-id': props.kit.id, 'data-brand-keep': '' }}
      current={props.active}
      thumbnail={
        <div class="h-12 w-20 shrink-0 overflow-hidden rounded-md border border-edge-muted">
          <div class="flex h-24 w-40 origin-top-left scale-50">
            <MiniApp kit={props.kit} mode="light" />
            <MiniApp kit={props.kit} mode="dark" />
          </div>
        </div>
      }
      title={
        <span class="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
          {props.kit.name}
          <KitBadges {...props} />
        </span>
      }
      hint={localized(props.kit.statusNote)}
      actions={
        <>
          <KitApply {...props} />
          <Show when={props.menu}>{props.menu}</Show>
        </>
      }
    />
  );
}

/** The More menu of a kit card. */
export function KitCardMenu(props: { name: string; children: JSX.Element }) {
  return (
    <Dropdown>
      <Dropdown.Trigger
        variant="ghost"
        size="icon-xs"
        aria-label={t('brandingStudio.moreActions', { name: props.name })}
      >
        <DotsIcon class="size-4" />
      </Dropdown.Trigger>
      <Dropdown.Content class="min-w-48 max-w-72">
        <Dropdown.Group>{props.children}</Dropdown.Group>
      </Dropdown.Content>
    </Dropdown>
  );
}

// The brand picker the start dialog and the demo controls share: Original
// Macro and the official Kira Secure Suite and Fintaro kits (plus the active kit), applied
// live through the Branding Studio's public engine API.
import { Select } from '@ui';
import { createMemo, createSignal, Show } from 'solid-js';
import { demoKitOffered } from '../settings/access';
import type { DemoLocale } from '../store/types';
import { type BrandKit, isOriginalKit, useBrandStudio } from '../studio/engine';
import { demoLocale } from './actions';

/** Featured kits offered beside Original Macro. */
const FEATURED_KIT_IDS: readonly string[] = [
  'kira',
  'fintaro-workspace',
  'fintaro-finance',
];

/** Keep the current selection visible even for a custom kit. */
function featuredKits(
  kits: readonly BrandKit[],
  active: BrandKit
): readonly BrandKit[] {
  const featured = kits.filter(
    (kit) =>
      (FEATURED_KIT_IDS.includes(kit.id) || isOriginalKit(kit)) &&
      demoKitOffered(kit.id)
  );
  return featured.some((kit) => kit.id === active.id)
    ? featured
    : [active, ...featured];
}

/** The kit's own note (e.g. „Entwurf (veraltet)“) in the interface language. */
export function kitNote(kit: BrandKit, locale: DemoLocale): string | undefined {
  return kit.statusNote?.[locale] ?? kit.statusNote?.de;
}

/** Two dots in the kit's colours, so options are told apart at a glance. */
export function KitSwatch(props: { kit: BrandKit }) {
  return (
    <span aria-hidden="true" class="flex shrink-0 -space-x-1">
      <span
        class="size-3.5 rounded-full border border-edge-muted"
        style={{ background: props.kit.colors.primary }}
      />
      <span
        class="size-3.5 rounded-full border border-edge-muted"
        style={{
          background:
            props.kit.colors.accent ??
            props.kit.colors.secondary ??
            props.kit.colors.primary,
        }}
      />
    </span>
  );
}

/** Picks the brand among the featured kits; applies it live. */
export function BrandSelect(props: {
  label: string;
  onPicked?: (kit: BrandKit) => void;
}) {
  const studio = useBrandStudio();
  const options = createMemo(() =>
    featuredKits(studio.kits(), studio.activeKit())
  );
  const locale = (): DemoLocale => demoLocale();
  const [open, setOpen] = createSignal(false);
  return (
    <Select<BrandKit>
      class="w-full min-w-0"
      options={[...options()]}
      optionValue="id"
      optionTextValue="name"
      value={studio.activeKit()}
      onOpenChange={setOpen}
      onChange={(kit) => {
        if (!kit) return;
        // The select reports its value again when its options change. A pick
        // is made in the open list, or is another kit (keys on the trigger).
        const picked = open() || kit.id !== studio.activeKit().id;
        studio.activate(kit.id);
        if (picked) props.onPicked?.(kit);
      }}
      disallowEmptySelection
      itemComponent={(itemProps) => (
        <Select.Item item={itemProps.item}>
          <span class="flex min-w-0 flex-1 items-center gap-2">
            <KitSwatch kit={itemProps.item.rawValue} />
            <span class="min-w-0 flex-1">
              <Select.ItemLabel class="block truncate">
                {itemProps.item.rawValue.name}
              </Select.ItemLabel>
              <Show when={kitNote(itemProps.item.rawValue, locale())}>
                {(note) => (
                  <span class="block truncate text-xs text-ink-muted">
                    {note()}
                  </span>
                )}
              </Show>
            </span>
          </span>
          <Select.ItemIndicator />
        </Select.Item>
      )}
    >
      <Select.Trigger
        aria-label={props.label}
        data-demo-panel-brand
        class="w-full"
      >
        <Select.Value<BrandKit>>
          {(state) => (
            <span class="flex min-w-0 items-center gap-2">
              <KitSwatch kit={state.selectedOption()} />
              <span class="truncate">{state.selectedOption().name}</span>
            </span>
          )}
        </Select.Value>
        <Select.Icon />
      </Select.Trigger>
      <Select.Content class="max-w-[calc(100vw-1rem)]" portalScope="local">
        <Select.Listbox />
      </Select.Content>
    </Select>
  );
}

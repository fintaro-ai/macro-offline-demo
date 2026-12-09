/**
 * The icons a sidebar tab can wear: the interface icons of Macro
 * (`@icon/system/regular`), each loaded only when something draws it, so the
 * 400-odd drawings stay out of the startup bundle. A tab's filled look (the
 * active state) is the `fill` drawing where the set has one.
 */
import type { NavIcon } from '@components/app/sidebar-next/nav-glyph';
import { lazy } from '@core/util/lazy';
import { Suspense } from 'solid-js';
import { DEFAULT_TAB_ICON } from './tabs';

const REGULAR = import.meta.glob<NavIcon>(
  '../../components/icon/system/regular/*.svg',
  { import: 'default', query: '?component-solid' }
);
const FILL = import.meta.glob<NavIcon>(
  '../../components/icon/system/fill/*-fill.svg',
  { import: 'default', query: '?component-solid' }
);

const fileName = (path: string) => path.split('/').at(-1) ?? '';

const REGULAR_LOADERS = new Map(
  Object.entries(REGULAR).map(([path, load]) => [
    fileName(path).replace(/\.svg$/, ''),
    load,
  ])
);
const FILL_LOADERS = new Map(
  Object.entries(FILL).map(([path, load]) => [
    fileName(path).replace(/-fill\.svg$/, ''),
    load,
  ])
);

/** Every pickable icon name, in alphabetical order. */
export const ICON_NAMES: readonly string[] = [...REGULAR_LOADERS.keys()].sort();

export function isKnownIcon(name: string): boolean {
  return REGULAR_LOADERS.has(name);
}

/** The name itself when the set has it, the default icon otherwise. */
export function resolveIconName(name: string): string {
  return isKnownIcon(name) ? name : DEFAULT_TAB_ICON;
}

function lazyIcon(load: () => Promise<NavIcon>): NavIcon {
  const Loaded = lazy(async () => ({ default: await load() }));
  // The fallback keeps the glyph's box, so a button does not jump on load.
  return (props) => (
    <Suspense fallback={<span aria-hidden="true" class={props.class} />}>
      <Loaded {...props} />
    </Suspense>
  );
}

const cache = new Map<string, { icon: NavIcon; iconActive: NavIcon }>();

/** A tab icon's regular and active drawings; the same object per name. */
export function tabIcon(name: string): { icon: NavIcon; iconActive: NavIcon } {
  const resolved = resolveIconName(name);
  let entry = cache.get(resolved);
  if (!entry) {
    const regular = REGULAR_LOADERS.get(resolved);
    const fill = FILL_LOADERS.get(resolved);
    const icon = lazyIcon(async () => {
      if (!regular) throw new Error(`Unknown icon ${resolved}`);
      return regular();
    });
    entry = { icon, iconActive: fill ? lazyIcon(fill) : icon };
    cache.set(resolved, entry);
  }
  return entry;
}

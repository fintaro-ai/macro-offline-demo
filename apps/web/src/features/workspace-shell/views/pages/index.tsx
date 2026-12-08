import { lazy } from '@core/util/lazy';
import { type Component, Show, Suspense } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import type { WorkspacePageId } from '../../core/pages';

type PageModule = { default: Component };

/** Every page module in this folder, loaded when first shown. */
const MODULES = import.meta.glob<PageModule>([
  './*.tsx',
  '!./index.tsx',
  '!./*.test.tsx',
]);

const PAGES = new Map<string, Component>(
  Object.entries(MODULES).map(([path, load]) => [
    path.slice(2, -'.tsx'.length),
    lazy(load),
  ])
);

/** Whether a page with this id is built yet. */
export function hasWorkspacePage(id: string): boolean {
  return PAGES.has(id);
}

/** One workspace page by id, loaded on demand; nothing for an unknown id. */
export function WorkspacePage(props: {
  id: WorkspacePageId | string;
  fallback?: Component;
}) {
  const page = () => PAGES.get(props.id);
  return (
    <Show when={page()} fallback={props.fallback && <props.fallback />}>
      {(component) => (
        <Suspense>
          <Dynamic component={component()} />
        </Suspense>
      )}
    </Show>
  );
}

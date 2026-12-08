/**
 * The variants' route view with its route params and shells stood in:
 * switching between two variants of one kit remounts the shell and stamps
 * the new id, and an unknown variant goes to /home.
 */
import { cleanup, render } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  mounts: [] as { variant: string; kit: string; layout: string }[],
  redirects: [] as string[],
}));

const route = vi.hoisted(() => ({
  variant: (() => undefined) as () => string | undefined,
}));

vi.mock('@app/components/app/boot-shell', () => ({
  dismissBootShell: () => undefined,
}));
vi.mock('@app/lib/i18n', () => ({
  interfaceLanguageReady: async () => undefined,
}));
vi.mock('@app/lib/split-router', () => ({
  useRouteParams: () => ({
    get variant() {
      return route.variant();
    },
  }),
}));
vi.mock('@solidjs/router', () => ({
  Navigate: (props: { href: string }) => {
    state.redirects.push(props.href);
    return null;
  },
  useNavigate: () => () => undefined,
}));
vi.mock('./page-language', () => ({
  adoptStoredInterfaceLanguage: () => false,
  followStoredInterfaceLanguage: () => () => undefined,
}));
vi.mock('./access', () => ({ variantsAvailable: () => true }));
vi.mock('./route', () => ({ variantRoute: {} }));
vi.mock('./registry', () => ({
  isVariant: (id: string | undefined) =>
    id === 'warmthunder' || id === 'warmthunder-tabs',
}));
vi.mock('./shells', () => {
  const Probe = (props: { variant: string; kit: string; layout: string }) => {
    state.mounts.push({
      variant: props.variant,
      kit: props.kit,
      layout: props.layout,
    });
    return <div data-probe={props.variant} />;
  };
  const shells: Record<string, unknown> = {
    warmthunder: { kit: 'warmthunder', layout: 'windows', component: Probe },
    'warmthunder-tabs': {
      kit: 'warmthunder',
      layout: 'tabs',
      component: Probe,
    },
  };
  return {
    SHELLS: shells,
    shellOf: (id: string | undefined) =>
      id !== undefined && Object.hasOwn(shells, id) ? shells[id] : undefined,
  };
});

import { VariantRouteView } from './variant-shell';

afterEach(() => {
  cleanup();
  state.mounts.length = 0;
  state.redirects.length = 0;
});

describe('VariantRouteView', () => {
  it('remounts the shell with the new id when the variant changes', () => {
    const [variant, setVariant] = createSignal<string | undefined>(
      'warmthunder'
    );
    route.variant = variant;
    const { container } = render(() => <VariantRouteView />);
    expect(state.mounts).toEqual([
      { variant: 'warmthunder', kit: 'warmthunder', layout: 'windows' },
    ]);

    setVariant('warmthunder-tabs');
    expect(state.mounts).toEqual([
      { variant: 'warmthunder', kit: 'warmthunder', layout: 'windows' },
      { variant: 'warmthunder-tabs', kit: 'warmthunder', layout: 'tabs' },
    ]);
    expect(
      container.querySelector('[data-probe]')?.getAttribute('data-probe')
    ).toBe('warmthunder-tabs');
    expect(state.redirects).toEqual([]);
  });

  it('sends an unknown variant home', () => {
    const [variant, setVariant] = createSignal<string | undefined>(
      'warmthunder'
    );
    route.variant = variant;
    const { container } = render(() => <VariantRouteView />);
    setVariant('nope');
    expect(state.redirects).toEqual(['/home']);
    expect(container.querySelector('[data-probe]')).toBeNull();
  });
});

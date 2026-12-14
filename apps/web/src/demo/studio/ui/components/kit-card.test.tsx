import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { originalMacroKit } from '../../engine/original';
import { KitCard, KitRow } from './kit-card';

afterEach(cleanup);

describe('a kit in the gallery', () => {
  for (const [name, View] of [
    ['card', KitCard],
    ['list row', KitRow],
  ] as const) {
    it(`applies from its ${name}, and shows Active once it is on screen`, () => {
      const kit = originalMacroKit();
      const onApply = vi.fn();
      render(() => <View kit={kit} active={false} onApply={onApply} />);
      const entry = document.querySelector<HTMLElement>(
        `[data-kit-id="${kit.id}"]`
      );
      expect(entry).not.toBeNull();
      fireEvent.click(
        screen.getByRole('button', { name: `Apply ${kit.name}` })
      );
      expect(onApply).toHaveBeenCalledTimes(1);
      cleanup();

      render(() => <View kit={kit} active onApply={onApply} />);
      expect(screen.queryByRole('button', { name: `Apply ${kit.name}` })).toBe(
        null
      );
      expect(screen.getByText('Active')).toBeTruthy();
    });
  }

  it('is one item of the list as a row', () => {
    const kit = originalMacroKit();
    render(() => <KitRow kit={kit} active onApply={() => undefined} />);
    const row = document.querySelector<HTMLElement>(
      `[data-kit-id="${kit.id}"]`
    );
    expect(row?.getAttribute('role')).toBe('listitem');
    expect(row?.getAttribute('aria-current')).toBe('true');
  });
});

import { describe, expect, it } from 'vitest';
import { channelRow } from './channel-steps';

/** The name a row's target is matched against. */
function matches(rowName: string, names: readonly string[] = []): boolean {
  const spec = channelRow({ id: 'c1', name: 'vertrieb' }, names);
  if (spec.by !== 'role' || !(spec.name instanceof RegExp)) {
    throw new Error('the channel row is found by role and a pattern');
  }
  return spec.name.test(rowName);
}

describe('channelRow', () => {
  it('finds the row whatever age its last message shows', () => {
    // The list writes the age straight after the name.
    expect(matches('vertrieb35m')).toBe(true);
    expect(matches('vertriebnow')).toBe(true);
    expect(matches('vertrieb')).toBe(true);
    expect(matches('Vertrieb2h')).toBe(true);
  });

  it('leaves a channel with a longer name alone', () => {
    const names = ['vertrieb', 'vertrieb-dach', 'kunde-donautal'];
    expect(matches('vertrieb-dach2h', names)).toBe(false);
    expect(matches('vertriebnow', names)).toBe(true);
    expect(matches('kunde-donautal1d', names)).toBe(false);
  });
});

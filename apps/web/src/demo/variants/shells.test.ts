import { describe, expect, it } from 'vitest';
import { VARIANTS } from './registry';
import { SHELLS, shellOf } from './shells';

describe('variant shells', () => {
  it('gives every registered variant a shell, and no other', () => {
    expect(Object.keys(SHELLS).sort()).toEqual(
      VARIANTS.map((variant) => variant.id).sort()
    );
  });

  it('offers Warmthunder in two layouts of one kit', () => {
    expect(shellOf('warmthunder')).toMatchObject({
      kit: 'warmthunder',
      layout: 'windows',
    });
    expect(shellOf('warmthunder-tabs')).toMatchObject({
      kit: 'warmthunder',
      layout: 'tabs',
    });
    expect(shellOf('warmthunder-tabs')?.component).toBe(
      shellOf('warmthunder')?.component
    );
  });

  it('knows no shell for an unknown or inherited id', () => {
    expect(shellOf(undefined)).toBeUndefined();
    expect(shellOf('macro')).toBeUndefined();
    expect(shellOf('constructor')).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { OPENUI_MAX_STATE_BYTES } from './contract';
import { copyOpenUIState } from './state';

describe('OpenUI state boundary', () => {
  it('snapshots hydration data without retaining a mutable parent reference', () => {
    const input = { $note: 'saved', form: { field: { value: 'original' } } };
    const copied = copyOpenUIState(input);
    expect(copied.isOk()).toBe(true);
    input.form.field.value = 'changed by parent';
    if (copied.isErr()) throw new Error('Expected valid fixture state.');
    expect(copied.value.form).toEqual({ field: { value: 'original' } });
  });

  it('normalizes the SDK metadata on unbound fields without dropping values', () => {
    const state = {
      local: { note: { value: 'typed', componentType: undefined } },
    };
    const copied = copyOpenUIState(state);
    if (copied.isErr()) throw new Error('Expected valid SDK field state.');
    expect(copied.value).toEqual({ local: { note: { value: 'typed' } } });
    expect(copyOpenUIState({ local: { note: { value: undefined } } }).isErr()).toBe(true);
  });

  it.each([
    { $note: Number.NaN },
    { $note: Number.POSITIVE_INFINITY },
    { $note: () => 'function' },
    { $note: { k: 'Comp', name: 'OpenUrl', args: [] } },
    { $note: { type: 'element', typeName: 'Input', props: {} } },
    { $note: { steps: [{ type: 'open_url', url: 'https://example.invalid' }] } },
    { $plan: [{ type: 'reset', targets: ['__proto__'] }] },
    { $note: { __reactive: 'assign', target: '$note', expr: null } },
    { $plan: [{ type: 'set', target: 'constructor', valueAST: { k: 'Null' } }] },
    JSON.parse('{"__proto__":{"polluted":true}}'),
    { constructor: { value: 'unsafe key' } },
    { $note: 'x'.repeat(OPENUI_MAX_STATE_BYTES + 1) },
  ])('rejects unsafe hydration or outbound state %#', (input) => {
    expect(copyOpenUIState(input).isErr()).toBe(true);
  });

  it('contains exceptions from untrusted getters without exposing their error', () => {
    const state = {
      get $note() {
        throw new Error('private-value');
      },
    };
    const result = copyOpenUIState(state);
    expect(result.isErr()).toBe(true);
    if (result.isOk()) throw new Error('Expected rejected fixture state.');
    expect(result.error).toEqual({ kind: 'invalid-state' });
  });

  it('rejects cyclic input with a bounded traversal', () => {
    const input: Record<string, unknown> = {};
    input.self = input;
    expect(copyOpenUIState(input).isErr()).toBe(true);
  });
});

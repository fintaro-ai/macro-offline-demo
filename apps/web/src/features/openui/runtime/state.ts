import { err, ok, Result } from 'neverthrow';
import {
  OPENUI_MAX_STATE_BYTES,
  type OpenUIIssue,
  type OpenUIState,
} from './contract';

const CONTROL_TYPES = new Set([
  'element',
  'set',
  'reset',
  'run',
  'open_url',
  'continue_conversation',
  'custom_action',
]);
const INTERPRETER_KEYS = [
  'k', 'steps', 'typeName', 'mappedProps', 'valueAST', '__reactive',
];

const FORBIDDEN_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'dangerouslySetInnerHTML',
  'innerHTML',
  'src',
  'srcSet',
  'href',
]);

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isForbiddenKey(key: string): boolean {
  return FORBIDDEN_KEYS.has(key) || FORBIDDEN_KEYS.has(key.replace(/^\$/, ''));
}

export function isFieldName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/.test(value) &&
    !isForbiddenKey(value) &&
    !INTERPRETER_KEYS.includes(value)
  );
}

function hasSafeValue(
  value: unknown,
  budget: { remaining: number },
  depth: number,
  allowSdkMetadata: boolean
): boolean {
  budget.remaining -= 1;
  if (depth > 16 || budget.remaining < 0) return false;
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return true;
  }
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) {
    return value.every((item) =>
      hasSafeValue(item, budget, depth + 1, allowSdkMetadata)
    );
  }
  if (!isRecord(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return false;
  // Stored form data cannot introduce executable parser nodes or action plans.
  if (
    INTERPRETER_KEYS.some((key) => key in value) ||
    (typeof value.type === 'string' && CONTROL_TYPES.has(value.type))
  ) {
    return false;
  }
  return Object.entries(value).every(([key, item]) => {
    if (isForbiddenKey(key)) return false;
    // SDK 1.2.0 wraps unbound fields as { value, componentType: undefined }.
    // JSON persistence omits only that optional metadata, never field values.
    if (
      allowSdkMetadata &&
      key === 'componentType' &&
      item === undefined &&
      Object.hasOwn(value, 'value')
    ) {
      return true;
    }
    return hasSafeValue(item, budget, depth + 1, allowSdkMetadata);
  });
}

function isState(value: unknown): value is OpenUIState {
  if (!isRecord(value)) return false;
  return hasSafeValue(value, { remaining: 8192 }, 0, false);
}

/** Clone at the boundary so parent updates cannot mutate a live renderer store. */
function copyState(
  value: unknown
): Result<OpenUIState, OpenUIIssue> {
  if (
    !isRecord(value) ||
    !hasSafeValue(value, { remaining: 8192 }, 0, true)
  ) {
    return err({ kind: 'invalid-state' });
  }
  const serialized = JSON.stringify(value);
  if (new TextEncoder().encode(serialized).byteLength > OPENUI_MAX_STATE_BYTES) {
    return err({ kind: 'invalid-state' });
  }
  const normalized: unknown = JSON.parse(serialized);
  if (!isState(normalized)) return err({ kind: 'invalid-state' });
  return ok(normalized);
}

const COPY_STATE = Result.fromThrowable(
  copyState,
  (): OpenUIIssue => ({ kind: 'invalid-state' })
);

/** Contain getter and serialization exceptions; reject unsafe data and cycles. */
export function copyOpenUIState(
  value: unknown
): Result<OpenUIState, OpenUIIssue> {
  return COPY_STATE(value).andThen((result) => result);
}

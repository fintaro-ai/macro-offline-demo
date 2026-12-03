/**
 * Checks what an agent sent against a tool's schema, at call time: browsers
 * hand the arguments over unchecked, and an agent corrects itself from a
 * message that names the argument and what it allows. Pure.
 */
import type { ToolInput, ToolInputSchema, ToolProperty } from './types';

/** Arguments that passed the schema, by name. */
export type CheckedInput = Readonly<Record<string, string | number | boolean>>;

/** A message for the agent: which argument is wrong and what it allows. */
export class ToolInputError extends Error {}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ENUM_VALUES_IN_MESSAGE = 12;

function isValidDay(value: string): boolean {
  if (!ISO_DAY.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1));
  return date.getUTCMonth() === (month ?? 1) - 1 && date.getUTCDate() === day;
}

function checkString(
  name: string,
  property: ToolProperty,
  value: unknown
): string {
  if (typeof value !== 'string') {
    throw new ToolInputError(`"${name}" must be a string.`);
  }
  const text = value.trim();

  if (property.enum && !property.enum.includes(text)) {
    const allowed = property.enum.slice(0, MAX_ENUM_VALUES_IN_MESSAGE);
    const more = property.enum.length > allowed.length ? ', …' : '';
    throw new ToolInputError(
      `"${name}" must be one of: ${allowed.join(', ')}${more}.`
    );
  }
  if (property.format === 'date' && !isValidDay(text)) {
    throw new ToolInputError(`"${name}" must be a date as YYYY-MM-DD.`);
  }
  if (property.maxLength !== undefined && text.length > property.maxLength) {
    throw new ToolInputError(
      `"${name}" must be at most ${property.maxLength} characters.`
    );
  }
  return text;
}

/** Agents send numbers as strings often enough to accept whole ones. */
function checkInteger(
  name: string,
  property: ToolProperty,
  value: unknown
): number {
  const number = typeof value === 'string' ? Number(value.trim()) : value;
  if (typeof number !== 'number' || !Number.isInteger(number)) {
    throw new ToolInputError(`"${name}" must be a whole number.`);
  }
  const min = property.minimum ?? Number.MIN_SAFE_INTEGER;
  const max = property.maximum ?? Number.MAX_SAFE_INTEGER;
  if (number < min || number > max) {
    throw new ToolInputError(`"${name}" must be between ${min} and ${max}.`);
  }
  return number;
}

function checkBoolean(name: string, value: unknown): boolean {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  throw new ToolInputError(`"${name}" must be true or false.`);
}

/**
 * The arguments the schema allows, trimmed and typed. Missing optional
 * arguments (and empty strings for them) are left out; a missing required
 * one, an unknown one or a wrong value throws `ToolInputError`.
 */
export function checkInput(
  schema: ToolInputSchema,
  input: ToolInput | null | undefined
): CheckedInput {
  const given = input ?? {};
  if (typeof given !== 'object' || Array.isArray(given)) {
    throw new ToolInputError('The arguments must be a JSON object.');
  }

  const known = Object.keys(schema.properties);
  const unknown = Object.keys(given).filter((name) => !known.includes(name));
  if (unknown.length > 0) {
    throw new ToolInputError(
      `Unknown argument "${unknown[0]}". Allowed: ${known.join(', ') || 'none'}.`
    );
  }

  const checked: Record<string, string | number | boolean> = {};
  for (const [name, property] of Object.entries(schema.properties)) {
    const value = given[name];
    const missing = value === undefined || value === null || value === '';
    if (missing) {
      if (schema.required.includes(name)) {
        throw new ToolInputError(`"${name}" is required.`);
      }
      continue;
    }

    if (property.type === 'string') {
      const text = checkString(name, property, value);
      if (text) checked[name] = text;
      else if (schema.required.includes(name)) {
        throw new ToolInputError(`"${name}" is required.`);
      }
    } else if (property.type === 'integer') {
      checked[name] = checkInteger(name, property, value);
    } else {
      checked[name] = checkBoolean(name, value);
    }
  }
  return checked;
}

/** A checked string argument, or undefined when it was left out. */
export function textOf(input: CheckedInput, name: string): string | undefined {
  const value = input[name];
  return typeof value === 'string' ? value : undefined;
}

export function numberOf(
  input: CheckedInput,
  name: string
): number | undefined {
  const value = input[name];
  return typeof value === 'number' ? value : undefined;
}

export function flagOf(input: CheckedInput, name: string): boolean {
  return input[name] === true;
}

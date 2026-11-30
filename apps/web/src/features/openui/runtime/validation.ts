import {
  createParser,
  split,
  tokenize,
  type ParseResult,
} from '@openuidev/lang-core';
import type { Library } from '@openuidev/react-lang';
import { err, ok, Result, type Result as ValidationResult } from 'neverthrow';
import {
  OPENUI_COMPONENT_NAMES,
  OPENUI_MAX_SOURCE_BYTES,
  OPENUI_MAX_STATEMENTS,
  OPENUI_MAX_LOCAL_ACTIONS,
  type OpenUIIssue,
} from './contract';
import { copyOpenUIState, isFieldName, isForbiddenKey, isRecord } from './state';

const COMPONENT_NAMES: ReadonlySet<string> = new Set(OPENUI_COMPONENT_NAMES);
const MAX_EXPANDED_BINDING_READS = 64;
const MAX_EXPANDED_OPERATORS = 64;
const LOCAL_ACTIONS = new Set(['Set', 'Reset']);
const FIELD_COMPONENTS = new Set(['Input', 'TextArea', 'Select']);
const DATA_ACTION_TYPES = new Set([
  'set',
  'reset',
  'run',
  'open_url',
  'continue_conversation',
  'custom_action',
]);
// Interpreter internals are not keys in user-authored DSL objects.
// Apply this only to source keys, before the parser creates legitimate ASTs.
const RESERVED_SOURCE_KEYS = new Set([
  'k',
  'steps',
  'targets',
  'typeName',
  'mappedProps',
  'valueAST',
  '__reactive',
]);
const RULE_NAMES = new Set([
  'required',
  'email',
  'min',
  'max',
  'minLength',
  'maxLength',
  'url',
  'numeric',
]);

function tokenKind(sample: string) {
  const token = tokenize(sample)[0];
  if (!token) throw new Error('The pinned OpenUI tokenizer is unavailable.');
  return token.t;
}

// Obtain discriminants from the pinned public tokenizer, without private imports.
const TYPE_TOKEN = tokenKind('Stack');
const IDENTIFIER_TOKEN = tokenKind('field');
const STATE_TOKEN = tokenKind('$field');
const STRING_TOKEN = tokenKind('"text"');
const CALL_TOKEN = tokenKind('@Set');
const EQUALS_TOKEN = tokenKind('=');
const COLON_TOKEN = tokenKind(':');
const LPAREN_TOKEN = tokenKind('(');
const RPAREN_TOKEN = tokenKind(')');
const LBRACE_TOKEN = tokenKind('{');
const RBRACE_TOKEN = tokenKind('}');
const COMMA_TOKEN = tokenKind(',');
const NEWLINE_TOKEN = tokenKind('\n');
const OPEN_TO_CLOSE = new Map([
  [LPAREN_TOKEN, tokenKind(')')],
  [tokenKind('['), tokenKind(']')],
  [tokenKind('{'), tokenKind('}')],
]);
const CLOSING_TOKENS = new Set(OPEN_TO_CLOSE.values());
const LITERAL_TOKENS = new Set([
  STRING_TOKEN,
  tokenKind('0'),
  tokenKind('true'),
  tokenKind('false'),
  tokenKind('null'),
  tokenKind('['),
  tokenKind(']'),
  LBRACE_TOKEN,
  RBRACE_TOKEN,
  COMMA_TOKEN,
  COLON_TOKEN,
]);

function isStateName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith('$') &&
    isFieldName(value.slice(1))
  );
}

type OpenUIToken = ReturnType<typeof tokenize>[number];

function hasLocalTargets(tokens: OpenUIToken[], index: number): boolean {
  const call = tokens[index];
  if (tokens[index + 1]?.t !== LPAREN_TOKEN) return false;
  const target = tokens[index + 2];
  if (target?.t !== STATE_TOKEN || !isStateName(target.v)) return false;
  if (call?.v === 'Set') return tokens[index + 3]?.t === COMMA_TOKEN;
  let next = index + 3;
  while (tokens[next]?.t === COMMA_TOKEN) {
    const additional = tokens[next + 1];
    if (additional?.t !== STATE_TOKEN || !isStateName(additional.v)) {
      return false;
    }
    next += 2;
  }
  return tokens[next]?.t === RPAREN_TOKEN;
}

function hasLiteralInitializer(tokens: OpenUIToken[]): boolean {
  const closers: number[] = [];
  return tokens.every((token, index) => {
    const closer = OPEN_TO_CLOSE.get(token.t);
    if (closer !== undefined) closers.push(closer);
    else if (CLOSING_TOKENS.has(token.t)) closers.pop();
    if (LITERAL_TOKENS.has(token.t)) return true;
    const previous = tokens[index - 1];
    return (
      (token.t === IDENTIFIER_TOKEN || token.t === TYPE_TOKEN) &&
      closers[closers.length - 1] === RBRACE_TOKEN &&
      (previous?.t === LBRACE_TOKEN || previous?.t === COMMA_TOKEN) &&
      tokens[index + 1]?.t === COLON_TOKEN
    );
  });
}

function validateTokens(source: string): ValidationResult<void, OpenUIIssue> {
  const rawTokens = tokenize(source);
  const tokens = rawTokens.filter((token) => token.t !== NEWLINE_TOKEN);
  if (tokens.length > 32768) return err({ kind: 'too-complex' });
  const closers: number[] = [];
  let assignments = 0;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token) continue;
    const closer = OPEN_TO_CLOSE.get(token.t);
    if (closer !== undefined) {
      closers.push(closer);
      if (closers.length > 64) return err({ kind: 'too-complex' });
    } else if (CLOSING_TOKENS.has(token.t)) {
      if (closers.pop() !== token.t) return err({ kind: 'incomplete' });
    }
    if (token.t === EQUALS_TOKEN) {
      assignments += 1;
      if (assignments > OPENUI_MAX_STATEMENTS) {
        return err({ kind: 'too-complex' });
      }
    }
    if (typeof token.v === 'number' && !Number.isFinite(token.v)) {
      return err({ kind: 'invalid-source' });
    }
    if (typeof token.v !== 'string') continue;
    if (
      token.t === CALL_TOKEN &&
      (!LOCAL_ACTIONS.has(token.v) || !hasLocalTargets(tokens, index))
    ) {
      return err({ kind: 'unsupported' });
    }
    if (token.t === STATE_TOKEN && !isStateName(token.v)) {
      return err({ kind: 'unsupported' });
    }
    if (
      token.t === TYPE_TOKEN &&
      (token.v === 'Query' ||
        token.v === 'Mutation' ||
        (tokens[index + 1]?.t === LPAREN_TOKEN &&
          token.v !== 'Action' &&
          !COMPONENT_NAMES.has(token.v)))
    ) {
      return err({ kind: 'unsupported' });
    }
    const previous = tokens[index - 1];
    const isObjectKey =
      closers[closers.length - 1] === RBRACE_TOKEN &&
      (previous?.t === LBRACE_TOKEN || previous?.t === COMMA_TOKEN) &&
      (token.t === STRING_TOKEN || token.t === IDENTIFIER_TOKEN) &&
      tokens[index + 1]?.t === COLON_TOKEN;
    if (isObjectKey && RESERVED_SOURCE_KEYS.has(token.v)) {
      return err({ kind: 'unsupported' });
    }
    if (
      (token.t === IDENTIFIER_TOKEN || token.t === STATE_TOKEN || isObjectKey) &&
      isForbiddenKey(token.v)
    ) {
      return err({ kind: 'unsupported' });
    }
  }
  if (closers.length > 0) return err({ kind: 'incomplete' });
  // The upstream parser evaluates state defaults before returning a graph.
  // Accept only literals there so reference/arithmetic expansion cannot run.
  for (const statement of split(rawTokens)) {
    if (
      statement.idTokenType === STATE_TOKEN &&
      !hasLiteralInitializer(statement.tokens)
    ) {
      return err({ kind: 'unsupported' });
    }
  }
  return ok(undefined);
}

function hasSafeRules(value: unknown): boolean {
  if (value == null) return true;
  if (!isRecord(value)) return false;
  return Object.entries(value).every(
    ([name, rule]) =>
      RULE_NAMES.has(name) &&
      (typeof rule === 'boolean' ||
        (typeof rule === 'number' && Number.isFinite(rule)))
  );
}

function isLiteralData(
  value: unknown,
  budget: { nodes: number; bytes: number },
  depth = 0
): boolean {
  budget.nodes += 1;
  if (budget.nodes > 8192 || depth > 16 || !isRecord(value)) return false;
  if (value.k === 'Null') return true;
  if (value.k === 'Bool') return typeof value.v === 'boolean';
  if (value.k === 'Num') return typeof value.v === 'number' && Number.isFinite(value.v);
  if (value.k === 'Str' && typeof value.v === 'string') {
    budget.bytes += new TextEncoder().encode(value.v).byteLength;
    return budget.bytes <= 64 * 1024;
  }
  if (value.k === 'Arr' && Array.isArray(value.els)) {
    return value.els.every((item) => isLiteralData(item, budget, depth + 1));
  }
  if (value.k === 'Obj' && Array.isArray(value.entries)) {
    return value.entries.every(
      (entry) =>
        Array.isArray(entry) &&
        entry.length === 2 &&
        typeof entry[0] === 'string' &&
        !isForbiddenKey(entry[0]) &&
        !RESERVED_SOURCE_KEYS.has(entry[0]) &&
        isLiteralData(entry[1], budget, depth + 1)
    );
  }
  return false;
}

function isSafeStateReference(value: unknown, names: ReadonlySet<string>): boolean {
  return (
    isRecord(value) &&
    value.k === 'StateRef' &&
    isStateName(value.n) &&
    names.has(value.n)
  );
}

function hasSafeRuleExpressions(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (!isRecord(value)) return false;
  if (value.k === 'Null') return true;
  if (value.k !== 'Obj' || !Array.isArray(value.entries)) return false;
  return value.entries.every((entry) => {
    if (!Array.isArray(entry) || entry.length !== 2) return false;
    const [name, rule] = entry;
    return (
      typeof name === 'string' &&
      RULE_NAMES.has(name) &&
      isRecord(rule) &&
      ((rule.k === 'Bool' && typeof rule.v === 'boolean') ||
        (rule.k === 'Num' && typeof rule.v === 'number' && Number.isFinite(rule.v)))
    );
  });
}

function hasSafeComponentExpression(value: Record<string, unknown>): boolean {
  if (typeof value.name !== 'string') return false;
  if (!FIELD_COMPONENTS.has(value.name) && value.name !== 'Form') return true;
  if (!isRecord(value.mappedProps)) return false;
  const name = value.mappedProps.name;
  if (!isRecord(name) || name.k !== 'Str' || !isFieldName(name.v)) return false;
  return (
    value.name === 'Form' ||
    hasSafeRuleExpressions(value.mappedProps.rules)
  );
}

function validateNode(
  value: Record<string, unknown>,
  stateNames: ReadonlySet<string>
): boolean {
  if (Object.keys(value).some(isForbiddenKey)) return false;
  if (
    value.k === 'StateRef' &&
    !isSafeStateReference(value, stateNames)
  ) {
    return false;
  }
  // Plain $bindings are supported. Explicit reactive assignment expressions
  // would execute arbitrary calculations on each input event.
  if (value.k === 'Assign') return false;
  if (
    value.k === 'Obj' &&
    (!Array.isArray(value.entries) ||
      value.entries.some(
        (entry) =>
          !Array.isArray(entry) ||
          typeof entry[0] !== 'string' ||
          isForbiddenKey(entry[0]) ||
          RESERVED_SOURCE_KEYS.has(entry[0])
      ))
  ) {
    return false;
  }
  if (value.k === 'RuntimeRef') return false;
  if (
    value.k === 'Comp' &&
    (typeof value.name !== 'string' ||
      (!COMPONENT_NAMES.has(value.name) &&
        !LOCAL_ACTIONS.has(value.name) &&
        value.name !== 'Action'))
  ) {
    return false;
  }
  if (value.k === 'Comp') {
    if (!hasSafeComponentExpression(value)) return false;
    if (value.name === 'Set') {
      if (
        !Array.isArray(value.args) ||
        value.args.length !== 2 ||
        !isSafeStateReference(value.args[0], stateNames) ||
        (!isSafeStateReference(value.args[1], stateNames) &&
          !isLiteralData(value.args[1], { nodes: 0, bytes: 0 }))
      ) {
        return false;
      }
    }
    if (value.name === 'Reset') {
      if (
        !Array.isArray(value.args) ||
        value.args.length === 0 ||
        !value.args.every((target) => isSafeStateReference(target, stateNames))
      ) {
        return false;
      }
    }
  }
  if (
    value.k === 'Member' &&
    typeof value.field === 'string' &&
    isForbiddenKey(value.field)
  ) {
    return false;
  }
  if (
    value.k === 'Index' &&
    isRecord(value.index) &&
    typeof value.index.v === 'string' &&
    isForbiddenKey(value.index.v)
  ) {
    return false;
  }
  if (typeof value.type === 'string' && DATA_ACTION_TYPES.has(value.type)) {
    return false;
  }
  if (value.type !== 'element') return true;
  if (
    typeof value.typeName !== 'string' ||
    !COMPONENT_NAMES.has(value.typeName) ||
    !isRecord(value.props) ||
    value.partial !== false
  ) {
    return false;
  }
  const props = value.props;
  if (
    (FIELD_COMPONENTS.has(value.typeName) || value.typeName === 'Form') &&
    !isFieldName(props.name)
  ) {
    return false;
  }
  if (FIELD_COMPONENTS.has(value.typeName) && !hasSafeRules(props.rules)) {
    return false;
  }
  return true;
}

/** Check expanded trees too: a short DAG can otherwise render exponentially. */
function validateGraph(result: ParseResult): ValidationResult<void, OpenUIIssue> {
  const stateNames = new Set(Object.keys(result.stateDeclarations));
  const pending: { value: unknown; depth: number }[] = [
    { value: result.root, depth: 0 },
    { value: result.rootExpression, depth: 0 },
    { value: result.stateDeclarations, depth: 0 },
  ];
  let nodes = 0;
  let elements = 0;
  let actions = 0;
  let bindingReads = 0;
  let operators = 0;
  let textBytes = 0;
  while (pending.length > 0) {
    const next = pending.pop();
    if (!next) break;
    nodes += 1;
    if (nodes > 32768 || next.depth > 64) {
      return err({ kind: 'too-complex' });
    }
    if (typeof next.value === 'string') {
      textBytes += new TextEncoder().encode(next.value).byteLength;
      if (textBytes > OPENUI_MAX_SOURCE_BYTES * 2) {
        return err({ kind: 'too-complex' });
      }
    }
    if (Array.isArray(next.value)) {
      for (const item of next.value) {
        pending.push({ value: item, depth: next.depth + 1 });
      }
      continue;
    }
    if (!isRecord(next.value)) continue;
    if (!validateNode(next.value, stateNames)) return err({ kind: 'unsupported' });
    if (next.value.k === 'Comp' && LOCAL_ACTIONS.has(String(next.value.name))) {
      actions += 1;
      if (actions > OPENUI_MAX_LOCAL_ACTIONS) {
        return err({ kind: 'too-complex' });
      }
    }
    if (next.value.k === 'StateRef') {
      bindingReads += 1;
      if (bindingReads > MAX_EXPANDED_BINDING_READS) {
        return err({ kind: 'too-complex' });
      }
    }
    if (next.value.k === 'BinOp' || next.value.k === 'UnaryOp') {
      operators += 1;
      if (operators > MAX_EXPANDED_OPERATORS) {
        return err({ kind: 'too-complex' });
      }
    }
    if (next.value.type === 'element') {
      elements += 1;
      if (elements > 4096) return err({ kind: 'too-complex' });
    }
    for (const item of Object.values(next.value)) {
      pending.push({ value: item, depth: next.depth + 1 });
    }
  }
  const state = copyOpenUIState(result.stateDeclarations);
  if (state.isErr()) return err(state.error);
  return ok(undefined);
}

export function createSourceValidator(library: Library) {
  const parser = createParser(library.toJSONSchema(), library.root);
  const parse = Result.fromThrowable(
    (source: string) => parser.parse(source),
    (): OpenUIIssue => ({ kind: 'invalid-source' })
  );
  function validate(source: string): ValidationResult<void, OpenUIIssue> {
    if (!source.trim()) return err({ kind: 'empty' });
    if (new TextEncoder().encode(source).byteLength > OPENUI_MAX_SOURCE_BYTES) {
      return err({ kind: 'too-large' });
    }
    if (
      source.includes(']]>openui:') ||
      source.includes('```')
    ) {
      return err({ kind: 'unsupported' });
    }
    const tokens = validateTokens(source);
    if (tokens.isErr()) return tokens;
    const parsed = parse(source);
    if (parsed.isErr()) return err(parsed.error);
    const result = parsed.value;
    if (result.meta.incomplete) return err({ kind: 'incomplete' });
    if (result.meta.unresolved.length > 0) return err({ kind: 'unresolved' });
    if (result.meta.statementCount > OPENUI_MAX_STATEMENTS) {
      return err({ kind: 'too-complex' });
    }
    if (result.queryStatements.length > 0 || result.mutationStatements.length > 0) {
      return err({ kind: 'unsupported' });
    }
    if (
      result.meta.errors.length > 0 ||
      result.root?.typeName !== 'Stack' ||
      result.rootExpression
    ) {
      return err({ kind: 'invalid-source' });
    }
    return validateGraph(result);
  }
  // No input exception from the lexer, parser, or graph may reach telemetry.
  const guarded = Result.fromThrowable(
    validate,
    (): OpenUIIssue => ({ kind: 'invalid-source' })
  );
  return (source: string): ValidationResult<void, OpenUIIssue> =>
    guarded(source).andThen((result) => result);
}

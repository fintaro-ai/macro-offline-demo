/**
 * The dashboard program language: one statement per name
 * (`root = Dashboard("Hallo", [b_termine], "…")`, `te = Query("termine_heute",
 * {}, {rows: []})`). This is the subset the original's generator and its
 * model emit: literals, arrays, objects with bare keys, block and `Query`
 * calls, references, member access (on a list it reads the field of every
 * row), `+ - * / %`, comparisons, `&& || !` and `?:`. A statement that does
 * not parse is skipped, so a program still streaming in shows what is there.
 */
import { match } from 'ts-pattern';
import { BLOCK_FIELDS, type BlockName, isBlockName } from './blocks';

export type Literal = string | number | boolean | null;

export type Expr =
  | { kind: 'lit'; value: Literal }
  | { kind: 'ref'; name: string }
  | { kind: 'arr'; items: Expr[] }
  | { kind: 'obj'; entries: [string, Expr][] }
  | { kind: 'call'; name: string; args: Expr[] }
  | { kind: 'member'; target: Expr; key: string }
  | { kind: 'index'; target: Expr; index: Expr }
  | { kind: 'unary'; op: '!' | '-'; arg: Expr }
  | { kind: 'binary'; op: string; left: Expr; right: Expr }
  | { kind: 'cond'; test: Expr; then: Expr; otherwise: Expr };

export type Statement = { name: string; source: string; expr: Expr | null };

export type ProgramError = {
  code: 'parse-failed' | 'unknown-component' | 'no-root';
  statement?: string;
  message: string;
};

export type Program = { statements: Statement[]; errors: ProgramError[] };

const STATEMENT_START = /^([A-Za-z_][\w]*)\s*=(?!=)\s*/;

/** Splits a program into statements; a statement may run over several lines. */
function splitStatements(text: string): { name: string; source: string }[] {
  const out: { name: string; source: string }[] = [];
  const clean = text.replace(/^```[a-z]*\n?|```\s*$/g, '');
  for (const line of clean.split('\n')) {
    const start = line.match(STATEMENT_START);
    if (start) {
      out.push({ name: start[1]!, source: line.slice(start[0].length) });
    } else if (out.length > 0 && line.trim()) {
      out[out.length - 1]!.source += `\n${line}`;
    }
  }
  return out;
}

type Token =
  | { t: 'str'; v: string }
  | { t: 'num'; v: number }
  | { t: 'id'; v: string }
  | { t: 'op'; v: string };

const OPERATORS = [
  '===',
  '!==',
  '==',
  '!=',
  '>=',
  '<=',
  '&&',
  '||',
  '(',
  ')',
  '[',
  ']',
  '{',
  '}',
  ',',
  ':',
  '.',
  '?',
  '+',
  '-',
  '*',
  '/',
  '%',
  '!',
  '>',
  '<',
];

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const c = source[i]!;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < source.length && source[j] !== c)
        j += source[j] === '\\' ? 2 : 1;
      if (j >= source.length) throw new Error('unterminated string');
      const raw = source.slice(i + 1, j);
      tokens.push({
        t: 'str',
        v:
          c === '"'
            ? (JSON.parse(`"${raw}"`) as string)
            : raw.replace(/\\(.)/g, '$1'),
      });
      i = j + 1;
      continue;
    }
    const number = source.slice(i).match(/^\d+(?:\.\d+)?(?:e[+-]?\d+)?/i);
    if (number) {
      tokens.push({ t: 'num', v: Number(number[0]) });
      i += number[0].length;
      continue;
    }
    const ident = source.slice(i).match(/^[A-Za-z_$][\w$]*/);
    if (ident) {
      tokens.push({ t: 'id', v: ident[0] });
      i += ident[0].length;
      continue;
    }
    const op = OPERATORS.find((o) => source.startsWith(o, i));
    if (!op) throw new Error(`unexpected "${c}"`);
    tokens.push({ t: 'op', v: op });
    i += op.length;
  }
  return tokens;
}

const BINARY_LEVELS: string[][] = [
  ['||'],
  ['&&'],
  ['==', '!=', '===', '!=='],
  ['>', '>=', '<', '<='],
  ['+', '-'],
  ['*', '/', '%'],
];

class Parser {
  private pos = 0;
  constructor(private readonly tokens: Token[]) {}

  parse(): Expr {
    const expr = this.conditional();
    if (this.pos < this.tokens.length) throw new Error('trailing input');
    return expr;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private isOp(v: string): boolean {
    const token = this.peek();
    return token?.t === 'op' && token.v === v;
  }

  private expect(v: string) {
    if (!this.isOp(v)) throw new Error(`expected "${v}"`);
    this.pos++;
  }

  private conditional(): Expr {
    const test = this.binary(0);
    if (!this.isOp('?')) return test;
    this.pos++;
    const then = this.conditional();
    this.expect(':');
    const otherwise = this.conditional();
    return { kind: 'cond', test, then, otherwise };
  }

  private binary(level: number): Expr {
    if (level >= BINARY_LEVELS.length) return this.unary();
    let left = this.binary(level + 1);
    for (;;) {
      const token = this.peek();
      if (token?.t !== 'op' || !BINARY_LEVELS[level]!.includes(token.v)) {
        return left;
      }
      this.pos++;
      left = {
        kind: 'binary',
        op: token.v,
        left,
        right: this.binary(level + 1),
      };
    }
  }

  private unary(): Expr {
    if (this.isOp('!') || this.isOp('-')) {
      const op = (this.tokens[this.pos++] as { v: '!' | '-' }).v;
      return { kind: 'unary', op, arg: this.unary() };
    }
    return this.postfix(this.primary());
  }

  private postfix(target: Expr): Expr {
    let expr = target;
    for (;;) {
      if (this.isOp('.')) {
        this.pos++;
        const key = this.peek();
        if (key?.t !== 'id') throw new Error('expected a field name');
        this.pos++;
        expr = { kind: 'member', target: expr, key: key.v };
      } else if (this.isOp('[')) {
        this.pos++;
        const index = this.conditional();
        this.expect(']');
        expr = { kind: 'index', target: expr, index };
      } else {
        return expr;
      }
    }
  }

  private list(close: string): Expr[] {
    const items: Expr[] = [];
    while (!this.isOp(close)) {
      items.push(this.conditional());
      if (!this.isOp(close)) this.expect(',');
    }
    this.pos++;
    return items;
  }

  private primary(): Expr {
    const token = this.tokens[this.pos++];
    if (!token) throw new Error('unexpected end');
    if (token.t === 'str' || token.t === 'num') {
      return { kind: 'lit', value: token.v };
    }
    if (token.t === 'id') {
      if (token.v === 'null' || token.v === 'undefined') {
        return { kind: 'lit', value: null };
      }
      if (token.v === 'true' || token.v === 'false') {
        return { kind: 'lit', value: token.v === 'true' };
      }
      if (this.isOp('(')) {
        this.pos++;
        return { kind: 'call', name: token.v, args: this.list(')') };
      }
      return { kind: 'ref', name: token.v };
    }
    if (token.v === '(') {
      const inner = this.conditional();
      this.expect(')');
      return inner;
    }
    if (token.v === '[') return { kind: 'arr', items: this.list(']') };
    if (token.v === '{') {
      const entries: [string, Expr][] = [];
      while (!this.isOp('}')) {
        const key = this.tokens[this.pos++];
        if (key?.t !== 'id' && key?.t !== 'str') {
          throw new Error('expected a key');
        }
        this.expect(':');
        entries.push([String(key.v), this.conditional()]);
        if (!this.isOp('}')) this.expect(',');
      }
      this.pos++;
      return { kind: 'obj', entries };
    }
    throw new Error(`unexpected "${token.v}"`);
  }
}

export function parseExpression(source: string): Expr {
  return new Parser(tokenize(source)).parse();
}

/** The expressions directly inside one. */
function childrenOf(expr: Expr): Expr[] {
  return match(expr)
    .with({ kind: 'lit' }, { kind: 'ref' }, () => [])
    .with({ kind: 'arr' }, (e) => e.items)
    .with({ kind: 'obj' }, (e) => e.entries.map(([, v]) => v))
    .with({ kind: 'call' }, (e) => e.args)
    .with({ kind: 'member' }, (e) => [e.target])
    .with({ kind: 'index' }, (e) => [e.target, e.index])
    .with({ kind: 'unary' }, (e) => [e.arg])
    .with({ kind: 'binary' }, (e) => [e.left, e.right])
    .with({ kind: 'cond' }, (e) => [e.test, e.then, e.otherwise])
    .exhaustive();
}

/** Visits an expression and everything inside it. */
function walk(expr: Expr, visit: (e: Expr) => void) {
  visit(expr);
  for (const child of childrenOf(expr)) walk(child, visit);
}

function unknownCalls(expr: Expr): string[] {
  const found: string[] = [];
  walk(expr, (e) => {
    if (e.kind === 'call' && e.name !== 'Query' && !isBlockName(e.name)) {
      found.push(e.name);
    }
  });
  return found;
}

/** Parses a whole program; later statements of the same name win. */
export function parseProgram(text: string): Program {
  const errors: ProgramError[] = [];
  const statements: Statement[] = [];
  for (const { name, source } of splitStatements(text)) {
    let expr: Expr | null = null;
    try {
      expr = parseExpression(source);
    } catch (error) {
      errors.push({
        code: 'parse-failed',
        statement: name,
        message: error instanceof Error ? error.message : String(error),
      });
    }
    if (expr) {
      for (const component of unknownCalls(expr)) {
        errors.push({
          code: 'unknown-component',
          statement: name,
          message: `unknown component ${component}`,
        });
      }
    }
    const existing = statements.findIndex((s) => s.name === name);
    const statement = { name, source: source.trim(), expr };
    if (existing === -1) statements.push(statement);
    else statements[existing] = statement;
  }
  if (!statements.some((s) => s.name === 'root' && s.expr)) {
    errors.push({ code: 'no-root', message: 'no root statement' });
  }
  return { statements, errors };
}

/**
 * Merges changed or new statements into a program: a statement of the same
 * name is replaced in place, a new one is added at the end.
 */
export function mergeStatements(program: string, patch: string): string {
  const base = splitStatements(program);
  for (const change of splitStatements(patch)) {
    const at = base.findIndex((s) => s.name === change.name);
    if (at === -1) base.push(change);
    else base[at] = change;
  }
  return base.map((s) => `${s.name} = ${s.source.trim()}`).join('\n');
}

const ROOT_LINE =
  /^root\s*=\s*Dashboard\(("(?:[^"\\]|\\.)*")\s*,\s*\[([^\]]*)\](?:\s*,\s*("(?:[^"\\]|\\.)*"))?\s*\)\s*$/m;

export type RootInfo = { titel: string; ids: string[]; untertitel: string };

/** The tile order from the root line. */
export function rootInfo(program: string): RootInfo | null {
  const m = program.match(ROOT_LINE);
  if (!m) return null;
  return {
    titel: JSON.parse(m[1]!) as string,
    ids: m[2]!
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    untertitel: m[3] ? (JSON.parse(m[3]) as string) : '',
  };
}

/** The program with the root's tiles replaced by `ids`. */
export function setRoot(program: string, ids: string[]): string {
  const info = rootInfo(program);
  if (!info) return program;
  const line = `root = Dashboard(${JSON.stringify(info.titel)}, [${ids.join(', ')}], ${JSON.stringify(info.untertitel)})`;
  return program.replace(/^root\s*=.*$/m, line);
}

// ---------- Evaluation ----------

export type BlockNode = {
  kind: 'block';
  name: BlockName;
  /** The statement it came from, for stable rendering; `#<n>` when inline. */
  key: string;
  props: Record<string, unknown>;
};

export type ToolCall = { tool: string; args: Record<string, unknown> };

export type Environment = {
  /** A tool's data, or `fallback` while it loads or when it fails. */
  query(call: ToolCall, fallback: unknown): unknown;
};

export function isBlockNode(value: unknown): value is BlockNode {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { kind?: unknown }).kind === 'block'
  );
}

function member(target: unknown, key: string): unknown {
  if (Array.isArray(target)) {
    if (key === 'length') return target.length;
    return target.map((item) => member(item, key));
  }
  if (typeof target === 'object' && target !== null) {
    return (target as Record<string, unknown>)[key];
  }
  return undefined;
}

function same(a: unknown, b: unknown): boolean {
  return a === b || (a == null && b == null);
}

const COMPARISONS: Record<string, (a: unknown, b: unknown) => boolean> = {
  '>': (a, b) => (a as number) > (b as number),
  '>=': (a, b) => (a as number) >= (b as number),
  '<': (a, b) => (a as number) < (b as number),
  '<=': (a, b) => (a as number) <= (b as number),
  '==': same,
  '===': same,
  '!=': (a, b) => !same(a, b),
  '!==': (a, b) => !same(a, b),
};

function arithmetic(op: string, a: unknown, b: unknown): unknown {
  if (op === '+') {
    if (typeof a === 'string' || typeof b === 'string') {
      return `${a ?? ''}${b ?? ''}`;
    }
    return Number(a ?? 0) + Number(b ?? 0);
  }
  const x = Number(a ?? 0);
  const y = Number(b ?? 0);
  if (op === '-') return x - y;
  if (op === '*') return x * y;
  if (op === '/') return y === 0 ? null : x / y;
  return y === 0 ? null : x % y;
}

/** Evaluates statements on demand against an environment that serves tools. */
export function createEvaluator(program: Program, env: Environment) {
  const byName = new Map(program.statements.map((s) => [s.name, s]));
  const cache = new Map<string, unknown>();
  const active = new Set<string>();
  let inline = 0;

  function statement(name: string): unknown {
    if (cache.has(name)) return cache.get(name);
    const found = byName.get(name);
    if (!found?.expr || active.has(name)) return undefined;
    active.add(name);
    const value = evaluate(found.expr, name);
    active.delete(name);
    cache.set(name, value);
    return value;
  }

  function call(expr: Extract<Expr, { kind: 'call' }>, key?: string) {
    const args = expr.args.map((arg) => evaluate(arg));
    if (expr.name === 'Query') {
      const [tool, toolArgs, fallback] = args;
      if (typeof tool !== 'string') return fallback ?? null;
      return env.query({ tool, args: asRecord(toolArgs) }, fallback ?? null);
    }
    if (!isBlockName(expr.name)) return null;
    const props: Record<string, unknown> = {};
    BLOCK_FIELDS[expr.name].forEach((field, i) => {
      if (args[i] !== undefined) props[field] = args[i];
    });
    return {
      kind: 'block',
      name: expr.name,
      key: key ?? `#${inline++}`,
      props,
    } satisfies BlockNode;
  }

  function binary(expr: Extract<Expr, { kind: 'binary' }>): unknown {
    const left = evaluate(expr.left);
    if (expr.op === '&&') return left ? evaluate(expr.right) : left;
    if (expr.op === '||') return left || evaluate(expr.right);
    const right = evaluate(expr.right);
    if (['+', '-', '*', '/', '%'].includes(expr.op)) {
      return arithmetic(expr.op, left, right);
    }
    return COMPARISONS[expr.op]?.(left, right) ?? false;
  }

  function evaluate(expr: Expr, key?: string): unknown {
    return match(expr)
      .with({ kind: 'lit' }, (e) => e.value)
      .with({ kind: 'ref' }, (e) => statement(e.name))
      .with({ kind: 'arr' }, (e) => e.items.map((item) => evaluate(item)))
      .with({ kind: 'obj' }, (e) =>
        Object.fromEntries(e.entries.map(([k, v]) => [k, evaluate(v)]))
      )
      .with({ kind: 'member' }, (e) => member(evaluate(e.target), e.key))
      .with({ kind: 'index' }, (e) =>
        member(evaluate(e.target), String(evaluate(e.index)))
      )
      .with({ kind: 'unary' }, (e) => {
        const value = evaluate(e.arg);
        return e.op === '!' ? !value : -Number(value ?? 0);
      })
      .with({ kind: 'binary' }, (e) => binary(e))
      .with({ kind: 'cond' }, (e) =>
        evaluate(e.test) ? evaluate(e.then) : evaluate(e.otherwise)
      )
      .with({ kind: 'call' }, (e) => call(e, key))
      .exhaustive();
  }

  return { statement, evaluate };
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Every `Query(...)` a program makes whose tool is named literally. */
export function toolCalls(program: Program): ToolCall[] {
  const calls: ToolCall[] = [];
  const seen = new Set<string>();
  const literal = createEvaluator(program, {
    query: (_c, fallback) => fallback,
  });
  for (const s of program.statements) {
    if (!s.expr) continue;
    walk(s.expr, (e) => {
      if (e.kind !== 'call' || e.name !== 'Query') return;
      const [tool, args] = e.args;
      if (tool?.kind !== 'lit' || typeof tool.value !== 'string') return;
      const call = {
        tool: tool.value,
        args: args ? asRecord(literal.evaluate(args)) : {},
      };
      const id = callId(call);
      if (seen.has(id)) return;
      seen.add(id);
      calls.push(call);
    });
  }
  return calls;
}

/** A stable id for a tool call: its name and its arguments, keys sorted. */
export function callId(call: ToolCall): string {
  const keys = Object.keys(call.args).sort();
  return `${call.tool}:${JSON.stringify(call.args, keys)}`;
}

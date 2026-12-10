/**
 * The app's route table, read from the source instead of copied: the route
 * definitions (`routes/routes.ts`, the demo's own routes) and their nesting
 * (`routes/app-router-view.tsx`). The acceptance suite fails on a route that
 * has neither a binding nor a stated reason to skip it (`bindings.ts`), so a
 * new route cannot slip past it.
 *
 * The sources import the whole app, which Bun cannot load, so this reads
 * them as text: `defineRoute({ id, path })` blocks and `<Route definition>`
 * elements.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const WEB_ROOT = resolve(import.meta.dir, '../../..');

/**
 * Files that define routes mounted by `app-router-view.tsx`. The demo's own
 * are optional: a base without that part of the demo does not have the file.
 */
const DEFINITION_FILES = [
  'src/routes/routes.ts',
  'src/demo/studio/route.ts',
  'src/demo/booking/connections/sign-in-route.ts',
  'src/demo/booking/simulator/route.ts',
  'src/demo/gallery/route.ts',
  'src/demo/variants/route.ts',
  'src/features/artifacts/route.ts',
].filter((file) => existsSync(join(WEB_ROOT, file)));

/** Files that hold the path constants those definitions refer to by name. */
const CONSTANT_FILES = [
  'src/demo/booking/connections/paths.ts',
  'src/demo/booking/simulator/route-path.ts',
  'src/features/artifacts/core/share-link.ts',
].filter((file) => existsSync(join(WEB_ROOT, file)));

const TREE_FILE = 'src/routes/app-router-view.tsx';

export type RouteDefinition = {
  /** The exported constant, e.g. `taskDetailRoute`. */
  name: string;
  /** Its own path segment(s); undefined for a pathless layout route. */
  path?: string;
  /** The full hash path template, e.g. `/tasks/:taskId`. */
  template: string;
  /** Names of the routes it is nested in, outermost first. */
  parents: string[];
};

function read(file: string): string {
  return readFileSync(join(WEB_ROOT, file), 'utf8');
}

/** The index after the bracket that closes the one at `open`. */
function closing(source: string, open: number): number {
  const pairs: Record<string, string> = { '(': ')', '{': '}', '[': ']' };
  const stack: string[] = [];
  for (let index = open; index < source.length; index += 1) {
    const char = source[index] as string;
    if (char === "'" || char === '"' || char === '`') {
      index = stringEnd(source, index);
      continue;
    }
    if (pairs[char]) stack.push(pairs[char] as string);
    else if (char === stack.at(-1)) {
      stack.pop();
      if (stack.length === 0) return index + 1;
    }
  }
  throw new Error(`unbalanced bracket at ${open}`);
}

function stringEnd(source: string, start: number): number {
  const quote = source[start];
  for (let index = start + 1; index < source.length; index += 1) {
    if (source[index] === '\\') index += 1;
    else if (source[index] === quote) return index;
  }
  return source.length;
}

/** `const NAME = 'value'` constants of a file, for paths given by name. */
function stringConstants(source: string): Map<string, string> {
  const constants = new Map<string, string>();
  for (const match of source.matchAll(
    /const\s+([A-Z][A-Z0-9_]*)\s*=\s*'([^']*)'/g
  )) {
    constants.set(match[1] as string, match[2] as string);
  }
  return constants;
}

/** The value of a top-level `key:` property of an object literal body. */
function property(body: string, key: string): string | undefined {
  let depth = 0;
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index] as string;
    if (char === "'" || char === '"' || char === '`') {
      index = stringEnd(body, index);
      continue;
    }
    if ('({['.includes(char)) depth += 1;
    else if (')}]'.includes(char)) depth -= 1;
    else if (
      depth === 2 &&
      body.startsWith(`${key}:`, index) &&
      /[\s{,]/.test(body[index - 1] ?? ' ')
    ) {
      const rest = body.slice(index + key.length + 1).trimStart();
      const literal = /^'([^']*)'|^`([^`]*)`/.exec(rest);
      if (literal) return literal[1] ?? literal[2];
      return /^[A-Za-z_][\w.]*/.exec(rest)?.[0];
    }
  }
  return undefined;
}

type Definition = { path?: string; spreads?: string };

function definitions(): Map<string, Definition> {
  const found = new Map<string, Definition>();
  for (const file of DEFINITION_FILES) {
    const source = read(file);
    const constants = stringConstants(
      [source, ...CONSTANT_FILES.map(read)].join('\n')
    );
    for (const match of source.matchAll(
      /export const (\w+) = defineRoute\(/g
    )) {
      const open = (match.index ?? 0) + match[0].length - 1;
      const body = source.slice(open, closing(source, open));
      const raw = property(body, 'path');
      // A template path (`${SHARED_PATH}/:documentId`) resolves each named
      // constant inside it; a plain name resolves to its value.
      const path =
        raw === undefined
          ? undefined
          : (constants.get(raw) ?? raw).replace(
              /\$\{(\w+)\}/g,
              (_, name: string) => constants.get(name) ?? _
            );
      found.set(match[1] as string, {
        path: path?.replace(/^\/+/, ''),
        // `defineRoute({ ...otherRoute, id })` keeps the other route's path.
        spreads: /^\(\{\s*\.\.\.(\w+),/.exec(body)?.[1],
      });
    }
  }
  for (const definition of found.values()) {
    if (definition.path === undefined && definition.spreads) {
      definition.path = found.get(definition.spreads)?.path;
    }
  }
  return found;
}

/**
 * The values a route allows for one of its parameters (`z.enum([...])` in its
 * definition); empty when the parameter is not an enum.
 */
export function routeParamValues(routeName: string, param: string): string[] {
  for (const file of DEFINITION_FILES) {
    const source = read(file);
    const start = source.indexOf(`export const ${routeName} = defineRoute(`);
    if (start < 0) continue;
    const open = source.indexOf('(', start);
    const body = source.slice(open, closing(source, open));
    const values = new RegExp(
      `\\b${param}:\\s*z\\.enum\\(\\[([^\\]]*)\\]`
    ).exec(body)?.[1];
    return values
      ? [...values.matchAll(/'([^']+)'/g)].map((m) => m[1] as string)
      : [];
  }
  return [];
}

/** Debug views every build registers: the literals before the gated spreads. */
function debugComponentIds(): string[] {
  const source = read('src/routes/routes.ts');
  const start = source.indexOf('const debugComponentIds = [');
  if (start < 0) return [];
  const open = source.indexOf('[', start);
  const body = source.slice(open + 1, closing(source, open) - 1);
  const ids: string[] = [];
  for (const line of body.split('\n')) {
    const literal = /^\s{2}'([^']+)',?\s*$/.exec(line);
    if (literal) ids.push(literal[1] as string);
  }
  return ids;
}

/** The route table: every `<Route definition={…}>` with its full template. */
export function readRouteTable(): RouteDefinition[] {
  const defined = definitions();
  const tree = read(TREE_FILE);
  const start = tree.indexOf('export function appRouteElements');
  const end = tree.indexOf('export function AppRouterView');
  const jsx = tree.slice(start, end);

  const table: RouteDefinition[] = [];
  const stack: string[] = [];
  const tag = /<Route\b|<\/Route>/g;
  for (let match = tag.exec(jsx); match; match = tag.exec(jsx)) {
    if (match[0] === '</Route>') {
      stack.pop();
      continue;
    }
    // The opening tag ends at the first `>` outside braces.
    let depth = 0;
    let index = match.index + match[0].length;
    for (; index < jsx.length; index += 1) {
      const char = jsx[index];
      if (char === '{') depth += 1;
      else if (char === '}') depth -= 1;
      else if (char === '>' && depth === 0) break;
    }
    const attributes = jsx.slice(match.index, index + 1);
    const selfClosing = attributes.endsWith('/>');
    const name = /definition=\{(\w+)\}/.exec(attributes)?.[1];
    tag.lastIndex = index + 1;
    // `WT_NATIVE_ROUTES.map((entry) => <Route definition={entry.route} />)`:
    // the Warmthunder kit's native windows are built by `nativeRoute(view)`,
    // which the parser cannot read. The kit check (`kit-check.ts`) visits them.
    if (attributes.includes('definition={entry.route}')) continue;
    if (!name) throw new Error(`<Route> without a definition: ${attributes}`);
    if (name === 'route') {
      // `debugRoutes.map(({ route }) => <Route definition={route} />)`.
      for (const id of debugComponentIds()) {
        table.push({
          name: `debugRoute:${id}`,
          path: `debug/${id}`,
          template: `/debug/${id}`,
          parents: ['appRoute'],
        });
      }
      continue;
    }
    const definition = defined.get(name);
    if (!definition) throw new Error(`route ${name} has no defineRoute`);
    const segments = [...stack, name]
      .map((entry) => defined.get(entry)?.path)
      .filter((segment): segment is string => Boolean(segment));
    table.push({
      name,
      path: definition.path,
      template: `/${segments.join('/')}`,
      parents: [...stack],
    });
    if (!selfClosing) stack.push(name);
  }
  if (stack.length) throw new Error(`unclosed <Route>: ${stack.join(' > ')}`);
  return table;
}

if (import.meta.main) {
  for (const route of readRouteTable()) {
    console.log(`${route.name.padEnd(44)} ${route.template}`);
  }
}

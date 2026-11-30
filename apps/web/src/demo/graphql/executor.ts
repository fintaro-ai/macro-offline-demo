import {
  type DocumentNode,
  type ExecutionResult,
  execute,
  GraphQLError,
  type GraphQLFieldResolver,
  type GraphQLTypeResolver,
  parse,
  subscribe,
  validate,
} from 'graphql';
import type { TypedDocumentNode } from '@graphql-typed-document-node/core';
import { recordDemoIssue } from '../runtime/diagnostics';
import { getDemoStore } from '../store/current';
import { emptyValueFor } from './defaults';
import { FIELDS_OF_NEWER_SCHEMAS } from './newer-schema';
import { subscribeTopic } from './pubsub';
import {
  type DemoGraphqlContext,
  findResolver,
  findSubscriptionSource,
  registeredResolverFields,
} from './resolvers';
import { getDemoSchema } from './schema';
import './root';
import './soup/resolvers';

export type DemoGraphqlRequest = {
  query: string;
  variables?: Record<string, unknown> | null;
  operationName?: string | null;
};

/** Root types whose defaulted fields are worth reporting as gaps. */
const REPORTED_PARENTS = new Set([
  'SoupQueryRoot',
  'CompleteMutationRoot',
  'CompleteSubscriptionRoot',
  'GraphqlUser',
]);

const DOCUMENTS = new Map<string, DocumentNode | ExecutionResult>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const fieldResolver: GraphQLFieldResolver<unknown, DemoGraphqlContext> = (
  source,
  args,
  context,
  info
) => {
  const resolver = findResolver(info.parentType.name, info.fieldName);
  if (resolver) return resolver(source, args, context, info);

  if (isRecord(source) && info.fieldName in source) {
    const value = source[info.fieldName];
    return typeof value === 'function'
      ? value.call(source, args, context, info)
      : value;
  }

  if (REPORTED_PARENTS.has(info.parentType.name)) {
    recordDemoIssue(
      'graphql-default',
      'GRAPHQL',
      `${info.parentType.name}.${info.fieldName}`,
      context.operationName ?? '(anonymous)'
    );
  }
  return emptyValueFor(info.returnType, info, context);
};

const typeResolver: GraphQLTypeResolver<unknown, DemoGraphqlContext> = (
  value,
  _context,
  info,
  abstractType
) => {
  if (isRecord(value) && typeof value.__typename === 'string') {
    return value.__typename;
  }
  const possible = info.schema.getPossibleTypes(abstractType);
  console.warn(
    `[demo] ${abstractType.name} value without __typename at ${info.fieldName}; using ${possible[0]?.name}`
  );
  return possible[0]?.name;
};

const subscribeFieldResolver: GraphQLFieldResolver<
  unknown,
  DemoGraphqlContext
> = (_source, args, context, info) => {
  const source = findSubscriptionSource(info.fieldName);
  if (!source) return subscribeTopic(info.fieldName, args);
  return wrapEvents(info.fieldName, source(args, context));
};

async function* wrapEvents(
  field: string,
  payloads: AsyncIterable<unknown>
): AsyncGenerator<Record<string, unknown>> {
  for await (const payload of payloads) yield { [field]: payload };
}

let resolversChecked = false;

/** Reports resolvers for types or fields the schema does not have (typos). */
function checkResolvers(): void {
  if (resolversChecked) return;
  resolversChecked = true;
  const schema = getDemoSchema();
  for (const { typeName, fieldName, owner } of registeredResolverFields()) {
    const type = schema.getType(typeName);
    const fields = type && 'getFields' in type ? type.getFields() : undefined;
    if (fields?.[fieldName]) continue;
    if (FIELDS_OF_NEWER_SCHEMAS.has(`${typeName}.${fieldName}`)) continue;
    recordDemoIssue(
      'graphql-error',
      'RESOLVER',
      `${typeName}.${fieldName}`,
      owner,
      'resolver for a field the schema does not have'
    );
  }
}

/** Parsed and validated once per query text. */
function prepare(query: string): DocumentNode | ExecutionResult {
  checkResolvers();
  const cached = DOCUMENTS.get(query);
  if (cached) return cached;

  let prepared: DocumentNode | ExecutionResult;
  try {
    const document = parse(query);
    const errors = validate(getDemoSchema(), document);
    prepared = errors.length ? { errors } : document;
  } catch (error) {
    prepared = {
      errors: [
        new GraphQLError(error instanceof Error ? error.message : String(error)),
      ],
    };
  }
  DOCUMENTS.set(query, prepared);
  return prepared;
}

function isDocument(
  value: DocumentNode | ExecutionResult
): value is DocumentNode {
  return 'kind' in value;
}

function createContext(
  operationName: string | undefined,
  extra?: Partial<DemoGraphqlContext>
): DemoGraphqlContext {
  const store = getDemoStore();
  return {
    store,
    viewerId: store.session.userId ?? '',
    locale: store.locale,
    now: new Date(),
    operationName,
    ...extra,
  };
}

function reportErrors(
  operationName: string | undefined,
  result: ExecutionResult
): void {
  if (!result.errors?.length) return;
  const message = result.errors.map((error) => error.message).join('; ');
  recordDemoIssue(
    'graphql-error',
    'GRAPHQL',
    operationName ?? '(anonymous)',
    operationName ?? '(anonymous)',
    message.slice(0, 500)
  );
}

/** Executes a query or mutation against the demo store. */
export async function executeDemoGraphql(
  request: DemoGraphqlRequest
): Promise<ExecutionResult> {
  const operationName = request.operationName ?? undefined;
  const prepared = prepare(request.query);
  if (!isDocument(prepared)) {
    reportErrors(operationName, prepared);
    return prepared;
  }

  const result = await execute({
    schema: getDemoSchema(),
    document: prepared,
    rootValue: {},
    contextValue: createContext(operationName),
    variableValues: request.variables ?? undefined,
    operationName,
    fieldResolver,
    typeResolver,
  });
  reportErrors(operationName, result);
  return result;
}

/**
 * Executes one of the app's own documents (e.g. `SoupDocument` from the
 * generated client) against the demo store. The REST Soup endpoints use it to
 * answer through the same resolvers and fragments as GraphQL.
 */
export async function executeDemoDocument<
  TData,
  TVariables extends Record<string, unknown>,
>(request: {
  document: TypedDocumentNode<TData, TVariables>;
  variables: TVariables;
  operationName: string;
  context?: Partial<DemoGraphqlContext>;
}): Promise<ExecutionResult<TData>> {
  checkResolvers();
  const result = await execute({
    schema: getDemoSchema(),
    document: request.document,
    rootValue: {},
    contextValue: createContext(request.operationName, request.context),
    variableValues: request.variables,
    operationName: request.operationName,
    fieldResolver,
    typeResolver,
  });
  reportErrors(request.operationName, result);
  // graphql-js returns untyped data; the document's own type describes it.
  return result as ExecutionResult<TData>;
}

/**
 * Starts a subscription: an async stream of results, or one result when the
 * operation is invalid (graphql-js `subscribe`).
 */
export async function subscribeDemoGraphql(
  request: DemoGraphqlRequest
): Promise<AsyncGenerator<ExecutionResult> | ExecutionResult> {
  const operationName = request.operationName ?? undefined;
  const prepared = prepare(request.query);
  if (!isDocument(prepared)) {
    reportErrors(operationName, prepared);
    return prepared;
  }

  return subscribe({
    schema: getDemoSchema(),
    document: prepared,
    rootValue: {},
    contextValue: createContext(operationName),
    variableValues: request.variables ?? undefined,
    operationName,
    fieldResolver,
    subscribeFieldResolver,
    typeResolver,
  });
}

/** Whether a document's selected operation is a subscription. */
export function isSubscriptionOperation(request: DemoGraphqlRequest): boolean {
  const prepared = prepare(request.query);
  if (!isDocument(prepared)) return false;
  const operations = prepared.definitions.filter(
    (definition) => definition.kind === 'OperationDefinition'
  );
  const selected = request.operationName
    ? operations.find(
        (operation) => operation.name?.value === request.operationName
      )
    : operations[0];
  return selected?.operation === 'subscription';
}

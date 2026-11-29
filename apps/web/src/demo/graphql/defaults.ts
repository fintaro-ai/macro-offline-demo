import {
  type GraphQLOutputType,
  type GraphQLResolveInfo,
  isAbstractType,
  isEnumType,
  isListType,
  isNonNullType,
  isObjectType,
  isScalarType,
} from 'graphql';
import { ids } from '../store/ids';
import type { DemoGraphqlContext } from './resolvers';

/** Field names whose `String!` holds a timestamp the UI parses. */
const TIMESTAMP_FIELD = /(?:At|Now|Time|Timestamp|Date)$/;

function responsePath(info: GraphQLResolveInfo): string {
  const keys: (string | number)[] = [];
  for (
    let path: GraphQLResolveInfo['path'] | undefined = info.path;
    path;
    path = path.prev
  ) {
    keys.unshift(path.key);
  }
  return keys.join('.');
}

function scalarValue(
  typeName: string,
  info: GraphQLResolveInfo,
  context: DemoGraphqlContext
): unknown {
  if (typeName === 'ID') {
    return info.fieldName === 'id' && info.parentType.name === 'GraphqlUser'
      ? context.viewerId
      : ids.uuid(
          `graphql-default:${context.operationName}:${responsePath(info)}`
        );
  }
  if (typeName === 'Int' || typeName === 'Float') return 0;
  if (typeName === 'Boolean') return false;
  if (typeName === 'JSON') return {};
  if (typeName === 'DateTime') return context.now.toISOString();
  if (TIMESTAMP_FIELD.test(info.fieldName)) return context.now.toISOString();
  return '';
}

/**
 * The schema-valid "nothing" for a field no resolver or source property
 * answers: `null` when nullable, `[]` for lists, `{}` for objects (whose own
 * fields then default the same way, so connections come back as empty
 * pages), the first member of an abstract type, the first enum value, and
 * 0 / false / '' for scalars.
 */
export function emptyValueFor(
  type: GraphQLOutputType,
  info: GraphQLResolveInfo,
  context: DemoGraphqlContext
): unknown {
  if (!isNonNullType(type)) return null;
  const inner = type.ofType;

  if (isListType(inner)) return [];
  if (isScalarType(inner)) return scalarValue(inner.name, info, context);
  if (isEnumType(inner)) return inner.getValues()[0]?.value ?? null;
  if (isObjectType(inner)) return {};
  if (isAbstractType(inner)) {
    const first = info.schema.getPossibleTypes(inner)[0];
    return first ? { __typename: first.name } : {};
  }
  return null;
}

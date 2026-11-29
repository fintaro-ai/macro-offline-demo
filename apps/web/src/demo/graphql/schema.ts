import { buildSchema, type GraphQLSchema } from 'graphql';
import serverSdl from '../../../../../static_assets/schema.graphql?raw';
import clientSdl from '../../../graphql-client-schema.graphql?raw';

let schema: GraphQLSchema | undefined;

/**
 * The server schema plus the client-only directives (`@cacheOnly`), built
 * once on the first GraphQL request. Block descriptions are dropped first:
 * they are two thirds of the SDL and nothing reads them.
 */
export function getDemoSchema(): GraphQLSchema {
  if (!schema) {
    const started = performance.now();
    const sdl = `${serverSdl}\n${clientSdl}`.replace(/"""[\s\S]*?"""/g, '');
    schema = buildSchema(sdl, { assumeValidSDL: true });
    console.debug(
      `[demo] GraphQL schema built in ${Math.round(performance.now() - started)} ms`
    );
  }
  return schema;
}

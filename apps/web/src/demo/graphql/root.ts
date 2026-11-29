import { registerResolvers } from './resolvers';

// The schema's only Query field. Everything else hangs off GraphqlUser.
registerResolvers(
  {
    Query: {
      user: (_source, _args, context) => ({ id: context.viewerId }),
    },
  },
  'graphql-core'
);

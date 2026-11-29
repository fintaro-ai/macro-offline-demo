import { defineRoutes } from '../runtime/router';
import { json, status } from '../runtime/reply';
import type { DemoGraphqlRequest } from './executor';

// The executor (graphql-js and the 290 KB schema) loads on the first request.
defineRoutes(
  'dss',
  (r) => {
    r.post('/items/soup/graphql', async (ctx) => {
      if (!ctx.store.session.signedIn)
        return status(401, { error: 'unauthorized' });
      const request = await ctx.json<DemoGraphqlRequest>();
      const { executeDemoGraphql } = await import('./executor');
      return json(await executeDemoGraphql(request));
    });
    // The server serves GraphiQL here; the app only ever POSTs.
    r.get('/items/soup/graphql', () =>
      status(405, { error: 'method_not_allowed' })
    );
  },
  'graphql'
);

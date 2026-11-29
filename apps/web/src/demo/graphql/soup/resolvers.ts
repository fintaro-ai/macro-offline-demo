import { registerResolvers } from '../resolvers';
import {
  findSoupEntity,
  type GroupedSoupInput,
  runGroupedSoup,
  runSoup,
  type SoupInput,
} from './engine';

registerResolvers(
  {
    GraphqlUser: {
      soup: (_source, args, context) =>
        runSoup(args.input as SoupInput, context),
      groupSoup: (_source, args, context) =>
        runGroupedSoup(args.input as GroupedSoupInput, context),
      soupEntity: (_source, args, context) =>
        findSoupEntity(
          args.input as { entityType: string; entityId: string },
          context
        ),
    },
  },
  'soup'
);

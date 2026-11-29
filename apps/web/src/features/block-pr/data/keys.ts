import { prForeignEntityKeys } from '@queries/storage/keys';

export function prForeignEntityQueryKey(id: string) {
  return prForeignEntityKeys['foreign-entity'](id).queryKey;
}

export function prMergeabilityQueryKey(id: string) {
  return ['github-pr', 'mergeability', id] as const;
}

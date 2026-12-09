/**
 * Deterministic ids of everything the lead-hunt scenes create. A replay, a
 * stop-and-start and a reload all address the same rows, so nothing is ever
 * created twice. Never use `ids.fresh()` for scene content.
 */
import { ids } from '../store/ids';
import type { LeadHuntIds } from './types';

const key = (what: string, n?: number): string =>
  n === undefined
    ? `live-edit:lead-hunt:${what}`
    : `live-edit:lead-hunt:${what}:${n}`;

export const leadHuntIds: LeadHuntIds = {
  file: ids.uuid(key('file')),
  session: ids.uuid(key('session')),
  database: ids.uuid(key('database')),
  table: ids.uuid(key('table')),
  thread: (n) => ids.uuid(key('thread', n)),
  draft: (n) => ids.uuid(key('draft', n)),
  row: (n) => ids.uuid(key('row', n)),
};

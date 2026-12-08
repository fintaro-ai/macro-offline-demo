import { ids } from '../../../store/ids';

/** Short ids for rows the workspace backend creates (`anf-…`, `ag_…`). */
export function newId(prefix = ''): string {
  return prefix + ids.fresh().replace(/-/g, '').slice(-14);
}

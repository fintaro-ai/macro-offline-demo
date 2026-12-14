/**
 * Group C: SyncLogin (identity, tenants, roles, data areas). Person
 * resolution goes through `identity/directory.ts` (SQLite until SyncLogin);
 * this port serves the IT rights pages, which need the tenant's people and
 * write their data-area groups (spec section 6).
 */
import type {
  ItRightsPage,
  ItRightsState,
} from '../../../../apps/web/src/features/workspace-shell/queries/it/types';
import type { RightsStateInput } from '../domain/commands';
import { NotConnectedError } from '../errors';
import type { Caller } from '../identity/caller';
import { HttpAdapter } from './http-adapter';

export interface SyncLoginPort {
  rightsPage(caller: Caller): Promise<ItRightsPage>;
  rights(caller: Caller): Promise<ItRightsState>;
  saveRights(
    caller: Caller,
    state: RightsStateInput
  ): Promise<{ ok: true; stand: ItRightsState }>;
}

const SYSTEM = 'SyncLogin';

export class NotConnectedSyncLogin implements SyncLoginPort {
  private fail(): never {
    throw new NotConnectedError(SYSTEM);
  }
  rightsPage = async () => this.fail();
  rights = async () => this.fail();
  saveRights = async () => this.fail();
}

/**
 * Skeleton of SyncLogin's HTTP adapter. Open questions (spec):
 * 4 – which id is `Persona.id` (SyncLogin subject or Macro user id);
 * 5 – may the gateway write data-area groups, and who wins on conflict.
 */
export class HttpSyncLogin extends HttpAdapter implements SyncLoginPort {
  constructor(baseUrl: string, token: string | undefined) {
    super(SYSTEM, baseUrl, token);
  }
  // TODO(question 4): the tenant's people with role and data areas.
  rightsPage = async () => this.todo('Rechte-Seite');
  // TODO(question 4): rights state merged with SyncLogin's groups.
  rights = async () => this.todo('Rechte');
  // TODO(question 5): write data-area groups back, or keep them here.
  saveRights = async () => this.todo('Rechte speichern');
}

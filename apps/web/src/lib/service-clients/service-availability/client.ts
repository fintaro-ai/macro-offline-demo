import { SERVER_HOSTS } from '@core/constant/servers';
import { fetchWithToken } from '@core/util/fetchWithToken';

const host: string = SERVER_HOSTS['document-storage-service'];

/**
 * `/availability` on DSS: what each colleague has said about being
 * interrupted. Read only, and read only where `enable-user-availability` is
 * on: with the flag off the app sends nothing here. The shapes are
 * hand-written rather than generated, because the endpoint is still an
 * experiment behind that flag; they move to the generated schemas when the
 * backend route lands.
 */
export type AvailabilityStatusWire = {
  userId: string;
  /** `free`, `focus`, `break` or `dnd` today; parsed by the query, which
   * drops a kind this build does not know. */
  kind: string;
  until: string | null;
  note: string | null;
  setAt: string;
};

type AvailabilityListResponse = { statuses?: AvailabilityStatusWire[] };

export const availabilityServiceClient = {
  /** Everyone's status; the client decides which have run out. */
  async listStatuses() {
    return (
      await fetchWithToken<AvailabilityListResponse>(`${host}/availability`, {
        method: 'GET',
      })
    ).map((response) => response.statuses ?? []);
  },
};

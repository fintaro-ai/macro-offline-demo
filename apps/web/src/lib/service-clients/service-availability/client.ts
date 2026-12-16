import { SERVER_HOSTS } from '@core/constant/servers';
import { fetchWithToken } from '@core/util/fetchWithToken';

const host: string = SERVER_HOSTS['document-storage-service'];

/**
 * `/availability` on DSS: what each colleague has said about being
 * interrupted. The shapes are hand-written rather than generated, because
 * the endpoint is still an experiment behind `enable-user-availability`;
 * they move to the generated schemas when the backend route lands.
 */
export type AvailabilityKindWire = 'free' | 'focus' | 'break' | 'dnd';

export type AvailabilityStatusWire = {
  userId: string;
  kind: AvailabilityKindWire;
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

  /** Sets the viewer's own; `free` clears it. */
  async setStatus(input: {
    kind: AvailabilityKindWire;
    until?: string | null;
    note?: string | null;
  }) {
    // The saved status comes back (nothing at all for `free`); the caller
    // rereads the list instead, so the body is of no use here.
    return (
      await fetchWithToken<AvailabilityStatusWire | null>(
        `${host}/availability`,
        {
          method: 'PUT',
          body: JSON.stringify(input),
          headers: { 'Content-Type': 'application/json' },
        }
      )
    ).map(() => undefined);
  },
};

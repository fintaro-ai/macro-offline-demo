/**
 * Shared plumbing of the HTTP adapter skeletons: base URL and token from
 * config, the caller's person passed along, trace context forwarded. No
 * external system's API is agreed yet, so each adapter method still throws
 * `NotImplementedYetError` (501) next to a TODO naming the open question;
 * `request` is what a finished method calls.
 */
import { Telemetry } from '@macro-inc/observability';
import { NotImplementedYetError, UpstreamError } from '../errors';
import type { Caller } from '../identity/caller';

/** How long an external system may take before the route answers 502. */
export const OUTBOUND_TIMEOUT_MS = 5000;

export class HttpAdapter {
  private readonly baseUrl: string;

  constructor(
    readonly system: string,
    baseUrl: string,
    private readonly token: string | undefined
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  protected todo(operation: string): never {
    throw new NotImplementedYetError(this.system, operation);
  }

  /** One JSON request in a client span; non-2xx answers become 502. */
  protected request(
    caller: Caller,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    body?: unknown
  ): Promise<unknown> {
    const spanName = `${this.system.toLowerCase()}.request`;
    return Telemetry.span(spanName, { kind: 'client' }, async (span) => {
      // The directory's opaque person id, never the Macro user id (an email).
      span.setAttr('workspace.tenant', caller.tenant);
      span.setAttr('workspace.person_id', caller.persona.id);

      const headers: Record<string, string> = {
        accept: 'application/json',
        // TODO(spec question 4): which person id the systems key by.
        'x-workspace-tenant': caller.tenant,
        'x-workspace-person': caller.persona.id,
      };
      if (this.token) headers.authorization = `Bearer ${this.token}`;
      if (body !== undefined) headers['content-type'] = 'application/json';
      span.injectTraceHeaders(headers);

      // The body is read inside the timeout, so a slow answer is a 502 too.
      try {
        const response = await fetch(`${this.baseUrl}${path}`, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(OUTBOUND_TIMEOUT_MS),
        });
        span.setAttr('http.response.status_code', response.status);
        if (!response.ok) {
          await response.body?.cancel();
          throw new UpstreamError(`${this.system} hat einen Fehler gemeldet`);
        }
        return await response.json();
      } catch (error) {
        span.error(error);
        if (error instanceof UpstreamError) throw error;
        throw new UpstreamError(`${this.system} gerade nicht erreichbar`);
      }
    });
  }
}

/**
 * Macro's existing APIs, called with the caller's own session (the
 * incoming cookie or bearer token is forwarded), so Macro's backend stays
 * unchanged and checks every call itself:
 *
 * - who am I: `GET /auth/user/legacy_user_permissions` (`/auth/user/me` has
 *   no `isAgent` and no name; agents must be refused);
 * - team: `GET /auth/team` (204 without a team);
 * - direct message: `POST /dss/channels/get_or_create_dm`;
 * - post: `POST /dss/messages/channel/<channel id>`.
 */
import { Telemetry } from '@macro-inc/observability';
import { z } from 'zod';
import { UpstreamError } from '../errors';

/** What identifies the caller to Macro, taken from the incoming request. */
export interface ForwardedAuth {
  cookie?: string;
  authorization?: string;
}

export interface MacroUser {
  userId: string;
  name: string | null;
}

export interface MacroPort {
  /** The signed-in person; null without a valid session or for an agent. */
  whoAmI(auth: ForwardedAuth): Promise<MacroUser | null>;
  /** Macro user ids of the caller's team (empty without a team). */
  teamMemberIds(auth: ForwardedAuth): Promise<string[]>;
  /** The caller's direct message with `recipientId`, created if missing. */
  directMessage(auth: ForwardedAuth, recipientId: string): Promise<string>;
  /** Posts `content` (Macro Markdown) into a channel as the caller. */
  postMessage(
    auth: ForwardedAuth,
    channelId: string,
    content: string
  ): Promise<void>;
}

const WHO_AM_I = z.object({
  userId: z.string(),
  isAgent: z.boolean(),
  name: z.string().nullish(),
});

const TEAM = z.object({
  members: z.array(z.object({ user_id: z.string() })),
});

const CHANNEL = z.object({ channel_id: z.string() });

/** A Macro answer with its body read (`null` when empty). */
interface MacroResponse {
  status: number;
  ok: boolean;
  body: unknown;
}

export class HttpMacroClient implements MacroPort {
  private readonly baseUrl: string;

  constructor(
    baseUrl: string,
    /** How long Macro may take before the route answers 502. */
    private readonly timeoutMs = 5000
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async whoAmI(auth: ForwardedAuth): Promise<MacroUser | null> {
    const response = await this.call(
      'macro.who_am_i',
      auth,
      'GET',
      '/auth/user/legacy_user_permissions'
    );
    if (response.status === 401 || response.status === 403) return null;
    if (!response.ok) throw new UpstreamError('Anmeldung nicht prüfbar');

    const parsed = WHO_AM_I.safeParse(response.body);
    if (!parsed.success) throw new UpstreamError('Anmeldung nicht prüfbar');
    if (!parsed.data.userId || parsed.data.isAgent) return null;
    return { userId: parsed.data.userId, name: parsed.data.name ?? null };
  }

  async teamMemberIds(auth: ForwardedAuth): Promise<string[]> {
    const response = await this.call('macro.team', auth, 'GET', '/auth/team');
    if (response.status === 204) return [];
    if (!response.ok) throw new UpstreamError('Team gerade nicht abrufbar');

    const parsed = TEAM.safeParse(response.body);
    if (!parsed.success) throw new UpstreamError('Team gerade nicht abrufbar');
    return parsed.data.members.map((member) => member.user_id);
  }

  async directMessage(auth: ForwardedAuth, recipientId: string) {
    const response = await this.call(
      'macro.direct_message',
      auth,
      'POST',
      '/dss/channels/get_or_create_dm',
      { recipient_id: recipientId }
    );
    if (!response.ok) throw new UpstreamError('Chat gerade nicht erreichbar');

    const parsed = CHANNEL.safeParse(response.body);
    if (!parsed.success)
      throw new UpstreamError('Chat gerade nicht erreichbar');
    return parsed.data.channel_id;
  }

  async postMessage(auth: ForwardedAuth, channelId: string, content: string) {
    const response = await this.call(
      'macro.post_message',
      auth,
      'POST',
      `/dss/messages/channel/${encodeURIComponent(channelId)}`,
      { content }
    );
    if (!response.ok) throw new UpstreamError('Chat gerade nicht erreichbar');
  }

  /**
   * One Macro request in a client span, with the session and trace
   * forwarded. The body is read here, inside the timeout, so a slow or
   * broken answer becomes 502 too.
   */
  private call(
    spanName: string,
    auth: ForwardedAuth,
    method: 'GET' | 'POST',
    path: string,
    body?: unknown
  ): Promise<MacroResponse> {
    return Telemetry.span(spanName, { kind: 'client' }, async (span) => {
      const headers: Record<string, string> = { accept: 'application/json' };
      if (auth.cookie) headers.cookie = auth.cookie;
      if (auth.authorization) headers.authorization = auth.authorization;
      if (body !== undefined) headers['content-type'] = 'application/json';
      span.injectTraceHeaders(headers);

      try {
        const response = await fetch(`${this.baseUrl}${path}`, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        span.setAttr('http.response.status_code', response.status);
        // Only a successful answer's body is read; error bodies are not JSON.
        if (!response.ok) await response.body?.cancel();
        const text = response.ok ? await response.text() : '';
        const json: unknown = text ? JSON.parse(text) : null;
        return { status: response.status, ok: response.ok, body: json };
      } catch (error) {
        span.error(error);
        throw new UpstreamError('Macro gerade nicht erreichbar');
      }
    });
  }
}

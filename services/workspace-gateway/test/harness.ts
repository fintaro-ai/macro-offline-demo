/**
 * Test harness: a fake Macro (a real HTTP server, so the gateway's Macro
 * client runs unchanged), an in-memory store with a seeded directory, and
 * the gateway app with every external system not connected.
 */
import { createApp, type Deps, type GatewayApp } from '../src/app';
import { SqlitePersonDirectory } from '../src/identity/directory';
import { HttpMacroClient } from '../src/macro/client';
import { NotConnectedBrain } from '../src/ports/brain';
import { NotConnectedPaperclip } from '../src/ports/paperclip';
import { NotConnectedSandbox } from '../src/ports/sandbox';
import { NotConnectedSyncLogin } from '../src/ports/synclogin';
import { openDatabase } from '../src/store/database';
import { JsonStore, type TenantStore } from '../src/store/json-store';

type FakeUser = { userId: string; name: string | null; isAgent: boolean };

/** Session token -> Macro user. */
const SESSIONS: Record<string, FakeUser> = {
  it: { userId: 'macro|it@example.test', name: 'Ida Admin', isAgent: false },
  vertrieb: {
    userId: 'macro|vertrieb@example.test',
    name: 'Mia Vertrieb',
    isAgent: false,
  },
  einkauf: {
    userId: 'macro|einkauf@example.test',
    name: 'Leo Einkauf',
    isAgent: false,
  },
  hr: {
    userId: 'macro|hr@example.test',
    name: 'Hana Personal',
    isAgent: false,
  },
  neu: { userId: 'macro|neu@example.test', name: 'Ben Neu', isAgent: false },
  agent: { userId: 'macro|agent@example.test', name: 'Bot', isAgent: true },
};

/** The Macro team every signed-in test person is on. */
const TEAM = [
  'macro|it@example.test',
  'macro|vertrieb@example.test',
  'macro|einkauf@example.test',
  'macro|hr@example.test',
  'macro|neu@example.test',
  'macro|agent@example.test',
];

export interface PostedMessage {
  channelId: string;
  senderId: string;
  content: string;
}

export interface FakeMacro {
  url: string;
  posted: PostedMessage[];
  directMessages: { from: string; to: string }[];
  failPosts: boolean;
  stop(): void;
}

function sessionOf(request: Request): FakeUser | undefined {
  const bearer = request.headers.get('authorization')?.replace('Bearer ', '');
  const cookie = request.headers
    .get('cookie')
    ?.match(/macro-session=([^;]+)/)?.[1];
  const token = bearer ?? cookie;
  return token ? SESSIONS[token] : undefined;
}

export function startFakeMacro(): FakeMacro {
  const fake: Omit<FakeMacro, 'url' | 'stop'> = {
    posted: [],
    directMessages: [],
    failPosts: false,
  };

  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      const user = sessionOf(request);
      if (!user) return new Response('unauthorized', { status: 401 });
      const path = new URL(request.url).pathname;

      if (path === '/auth/user/legacy_user_permissions') {
        return Response.json({
          userId: user.userId,
          isAgent: user.isAgent,
          name: user.name,
          email: 'hidden@example.test',
          permissions: [],
        });
      }

      if (path === '/auth/team') {
        return Response.json({
          team: { id: 'team-1' },
          members: TEAM.map((id) => ({ user_id: id, team_id: 'team-1' })),
        });
      }

      if (path === '/dss/channels/get_or_create_dm') {
        const body: { recipient_id: string } = await request.json();
        fake.directMessages.push({ from: user.userId, to: body.recipient_id });
        return Response.json({
          action: 'created',
          channel_id: `dm-${body.recipient_id}`,
        });
      }

      const post = path.match(/^\/dss\/messages\/channel\/(.+)$/);
      if (post?.[1] && request.method === 'POST') {
        if (fake.failPosts) return new Response('boom', { status: 500 });
        const body: { content: string } = await request.json();
        fake.posted.push({
          channelId: decodeURIComponent(post[1]),
          senderId: user.userId,
          content: body.content,
        });
        return Response.json({ id: 'message-1' });
      }

      return new Response('not found', { status: 404 });
    },
  });

  return Object.assign(fake, {
    url: `http://localhost:${server.port}`,
    stop: () => server.stop(true),
  });
}

export interface Gateway {
  app: GatewayApp;
  macro: FakeMacro;
  directory: SqlitePersonDirectory;
  store: (tenant?: string) => TenantStore;
  stop(): void;
}

/** A fixed clock: 10:00 in Vienna. */
export const NOW = new Date('2026-12-14T09:00:00.000Z');

export function startGateway(overrides: Partial<Deps> = {}): Gateway {
  const macro = startFakeMacro();
  const db = openDatabase(':memory:');
  const directory = new SqlitePersonDirectory(db);
  const store = new JsonStore(db);

  directory.upsertPerson({
    macroUserId: 'macro|it@example.test',
    tenant: 'acme',
    personId: 'it',
    name: 'Ida Admin',
    vorname: 'Ida',
    titel: 'IT-Leitung',
    abteilung: 'IT',
    rolle: 'it-admin',
    gruppen: ['it', 'alle'],
    rechtegruppen: ['mitarbeitende', 'it'],
    farbe: '#3e4859',
  });
  directory.upsertPerson({
    macroUserId: 'macro|vertrieb@example.test',
    tenant: 'acme',
    personId: 'vertrieb1',
    name: 'Mia Vertrieb',
    vorname: 'Mia',
    titel: 'Vertrieb Innendienst',
    abteilung: 'Vertrieb',
    rolle: 'mitarbeiter',
    gruppen: ['vertrieb', 'projekt-x', 'alle'],
    rechtegruppen: ['mitarbeitende'],
    farbe: '#e8961e',
  });
  directory.upsertPerson({
    macroUserId: 'macro|einkauf@example.test',
    tenant: 'acme',
    personId: 'einkauf1',
    name: 'Leo Einkauf',
    vorname: 'Leo',
    titel: 'Einkauf',
    abteilung: 'Office / Verwaltung',
    rolle: 'mitarbeiter',
    gruppen: ['office', 'alle'],
    rechtegruppen: ['einkauf'],
    farbe: '#2f6db3',
  });
  directory.upsertPerson({
    macroUserId: 'macro|hr@example.test',
    tenant: 'acme',
    personId: 'hr1',
    name: 'Hana Personal',
    vorname: 'Hana',
    titel: 'Personal',
    abteilung: 'Office / Verwaltung',
    rolle: 'hr',
    gruppen: ['office', 'alle'],
    rechtegruppen: [],
    farbe: '#1d7a52',
  });
  directory.upsertPerson({
    macroUserId: 'macro|outside@example.test',
    tenant: 'acme',
    personId: 'outside1',
    name: 'Olaf Draussen',
    vorname: 'Olaf',
    titel: 'Extern',
    abteilung: 'Vertrieb',
    rolle: 'mitarbeiter',
    gruppen: ['vertrieb', 'alle'],
    rechtegruppen: ['mitarbeitende'],
    farbe: '#9e6614',
  });
  directory.upsertDataArea('acme', {
    id: 'projekt-x',
    label: 'Projekt X',
    art: 'projekt',
  });

  const app = createApp({
    macro: new HttpMacroClient(macro.url),
    directory,
    store,
    brain: new NotConnectedBrain(),
    synclogin: new NotConnectedSyncLogin(),
    paperclip: new NotConnectedPaperclip(),
    sandbox: new NotConnectedSandbox(),
    now: () => NOW,
    ...overrides,
  });

  return {
    app,
    macro,
    directory,
    store: (tenant = 'acme') => store.forTenant(tenant),
    stop: () => {
      macro.stop();
      db.close();
    },
  };
}

export type Session = keyof typeof SESSIONS | 'invalid' | null;

/** Calls the gateway as `session` (bearer token; `cookie: true` sends it as a cookie). */
export function call(
  gateway: Gateway,
  method: string,
  path: string,
  options: {
    session?: Session;
    body?: unknown;
    rawBody?: string;
    cookie?: boolean;
  } = {}
): Promise<Response> {
  const headers: Record<string, string> = {};
  const session = options.session === undefined ? 'vertrieb' : options.session;
  if (session && options.cookie) headers.cookie = `macro-session=${session}`;
  if (session && !options.cookie) headers.authorization = `Bearer ${session}`;

  let body: string | undefined = options.rawBody;
  if (options.body !== undefined) body = JSON.stringify(options.body);
  if (body !== undefined) headers['content-type'] = 'application/json';

  return Promise.resolve(gateway.app.request(path, { method, headers, body }));
}

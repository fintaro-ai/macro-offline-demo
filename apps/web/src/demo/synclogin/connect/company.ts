/**
 * What a company's SyncLogin domain stands for, answered in the page: only the
 * demo team's own invented `.example` domain is set up. No request is made.
 */
import { err, ok, type Result } from 'neverthrow';
import type { ConnectorRow } from '../../handlers/ai-agents-routines-search/cognition/connectors';
import { TABLES } from '../../handlers/ai-agents-routines-search/shared/tables';
import { delay } from '../../runtime/timing';
import { DEMO_TEAM } from '../../seed/world';
import { getDemoStore } from '../../store/current';

/** What the person sees before anything is connected. */
export type SyncLoginCompany = {
  /** The connection's name in the list. */
  name: string;
  signInHost: string;
  /** Where agents would reach it. */
  serverUrl: string;
};

export type DomainProblem = 'not-a-domain' | 'not-set-up' | 'already-connected';

/** Long enough to read that the domain is being checked. */
const CHECK_MS = 600;

const DOMAIN = /^(?:[\p{L}\d](?:[\p{L}\d-]*[\p{L}\d])?\.)+\p{L}{2,}$/u;

/** The one domain the demo answers for. */
export function demoDomain(): string {
  return DEMO_TEAM.domain;
}

function isConnected(serverUrl: string): boolean {
  return getDemoStore()
    .table<ConnectorRow>(TABLES.connectors)
    .list()
    .some(({ target }) => target.type === 'server' && target.url === serverUrl);
}

export function companyAt(
  input: string
): Result<SyncLoginCompany, DomainProblem> {
  const domain = input.trim().toLowerCase();
  if (!DOMAIN.test(domain)) return err('not-a-domain');
  if (domain !== demoDomain()) return err('not-set-up');
  const signInHost = `login.${domain}`;
  const serverUrl = `https://${signInHost}/agents`;
  if (isConnected(serverUrl)) return err('already-connected');
  return ok({
    name: `SyncLogin · ${DEMO_TEAM.shortName}`,
    signInHost,
    serverUrl,
  });
}

export async function checkDomain(input: string) {
  await delay(CHECK_MS);
  return companyAt(input);
}

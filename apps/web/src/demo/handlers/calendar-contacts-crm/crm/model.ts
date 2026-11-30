/**
 * The CRM's rows: companies and their contacts (keyed like `seed/world.ts`,
 * `company:<key>`), team deal stages, settings, blocked domains and the
 * email-privacy choices, plus their wire shapes on `/dss/crm/…`.
 */
import type { CrmCompanyResponse } from '@service-storage/generated/schemas/crmCompanyResponse';
import type { CrmContactResponse } from '@service-storage/generated/schemas/crmContactResponse';
import type { DemoStore } from '../../../store/store';
import { ids } from '../../../store/ids';
import { DEMO_TEAM } from '../../../seed/world';

export const CRM_TABLES = {
  companies: 'crm_companies',
  contacts: 'crm_contacts',
  blockedDomains: 'crm_blocked_domains',
  excludedThreads: 'crm_excluded_threads',
  merges: 'crm_merges',
} as const;

export const CRM_KV = {
  settings: 'crm:settings',
  privacy: 'crm:email-privacy',
  policy: 'crm:email-policy',
  stages: 'crm:stages',
} as const;

export const CRM_TEAM_ID = ids.uuid(`team:${DEMO_TEAM.key}`);

/** Personal mail providers: their addresses never name a company. */
export const PERSONAL_PROVIDERS = new Set([
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'web.de',
  'gmx.de',
  'gmx.at',
  'gmx.net',
  'aon.at',
  'chello.at',
  't-online.de',
  'icloud.com',
  'yahoo.com',
  'yahoo.de',
]);

export type CrmStageKey =
  | 'lead'
  | 'qualified'
  | 'proposal'
  | 'negotiation'
  | 'won'
  | 'customer'
  | 'lost'
  | 'partner';

export type CrmDomainRow = { id: string; domain: string; createdAt: string };

export type CrmCompanyRow = {
  id: string;
  key: string;
  teamId: string;
  name: string;
  description: string | null;
  domains: CrmDomainRow[];
  emailSync: boolean;
  hidden: boolean;
  city: string;
  country: 'AT' | 'DE' | 'CH';
  industry: string;
  /** Seeded values, written into the property system on load. */
  stage: CrmStageKey | null;
  ownerId: string | null;
  revenue: number | null;
  lastInteraction: string;
  createdAt: string;
  updatedAt: string;
  viewedAt: string | null;
  mergedInto?: string;
};

export type CrmPhoneRow = { phone: string; source: 'manual' | 'csv' | 'call' };

export type CrmContactRow = {
  id: string;
  teamId: string;
  companyId: string | null;
  name: string | null;
  /** Primary first. */
  emails: string[];
  phones: CrmPhoneRow[];
  /** Job title, shown as the contact's Position property. */
  position: string | null;
  hidden: boolean;
  firstInteraction: string;
  lastInteraction: string;
  createdAt: string;
  updatedAt: string;
  viewedAt: string | null;
  mergedInto?: string;
};

export type CrmBlockedDomainRow = { id: string; domain: string; createdAt: string };

export type CrmExcludedThreadRow = {
  id: string;
  linkId: string;
  subject: string | null;
};

export type CrmSettings = {
  closedStageKeys: CrmStageKey[];
  deleteRecordsRole: 'admin' | 'owner';
  editStagesRole: 'admin' | 'owner';
  moveClosedDealsRole: 'admin' | 'owner';
  excludePersonalEmails: boolean;
  teamViews: unknown;
  defaultTeamViewId: string | null;
};

export type CrmPrivacy = {
  enabled: boolean;
  personalDomains: string[];
  teamDomains: string[];
};

export function companiesTable(store: DemoStore) {
  return store.table<CrmCompanyRow>(CRM_TABLES.companies);
}

export function contactsTable(store: DemoStore) {
  return store.table<CrmContactRow>(CRM_TABLES.contacts);
}

export function blockedDomainsTable(store: DemoStore) {
  return store.table<CrmBlockedDomainRow>(CRM_TABLES.blockedDomains);
}

export function excludedThreadsTable(store: DemoStore) {
  return store.table<CrmExcludedThreadRow>(CRM_TABLES.excludedThreads);
}

export function domainOf(email: string): string {
  return email.split('@')[1]?.toLowerCase() ?? '';
}

export function isPersonalEmail(email: string): boolean {
  return PERSONAL_PROVIDERS.has(domainOf(email));
}

/** A company's domains, primary first. */
export function companyDomains(company: CrmCompanyRow): string[] {
  return company.domains.map((entry) => entry.domain);
}

/** The company whose domain an address is on, if any. */
export function companyForEmail(
  store: DemoStore,
  email: string
): CrmCompanyRow | undefined {
  const domain = domainOf(email);
  if (!domain || PERSONAL_PROVIDERS.has(domain)) return undefined;
  return companiesTable(store).list(
    (company) =>
      !company.mergedInto &&
      company.domains.some((entry) => entry.domain === domain)
  )[0];
}

export function liveContacts(store: DemoStore): CrmContactRow[] {
  return contactsTable(store).list((contact) => !contact.mergedInto);
}

export function liveCompanies(store: DemoStore): CrmCompanyRow[] {
  return companiesTable(store).list((company) => !company.mergedInto);
}

/** Effective hidden state: a contact under an archived company is hidden too. */
export function contactHidden(store: DemoStore, contact: CrmContactRow): boolean {
  if (contact.hidden) return true;
  if (!contact.companyId) return false;
  return companiesTable(store).get(contact.companyId)?.hidden ?? false;
}

export function toContactResponse(
  store: DemoStore,
  contact: CrmContactRow
): CrmContactResponse {
  const company = contact.companyId
    ? companiesTable(store).get(contact.companyId)
    : undefined;
  const domains = company ? companyDomains(company) : [];
  const companyDomainEmails = contact.emails.filter((email) =>
    domains.includes(domainOf(email))
  );
  const primary = contact.emails[0];
  return {
    id: contact.id,
    companyId: contact.companyId,
    name: contact.name,
    email: primary ?? null,
    emails: contact.emails,
    companyDomain: companyDomainEmails.length > 0,
    companyDomainEmails,
    personalEmail: primary ? isPersonalEmail(primary) : false,
    hidden: contactHidden(store, contact),
    firstInteraction: contact.firstInteraction,
    lastInteraction: contact.lastInteraction,
    createdAt: contact.createdAt,
    updatedAt: contact.updatedAt,
  };
}

/** Contacts of a company in the server's order: name, then the unnamed. */
export function companyContacts(
  store: DemoStore,
  companyId: string,
  options: { archived?: boolean } = {}
): CrmContactRow[] {
  return liveContacts(store)
    .filter(
      (contact) =>
        contact.companyId === companyId &&
        (options.archived === undefined ||
          contactHidden(store, contact) === options.archived)
    )
    .sort((a, b) => {
      if (a.name && !b.name) return -1;
      if (!a.name && b.name) return 1;
      return (a.name ?? a.emails[0] ?? '').localeCompare(
        b.name ?? b.emails[0] ?? '',
        'de'
      );
    });
}

export function toCompanyResponse(
  store: DemoStore,
  company: CrmCompanyRow,
  includeContacts = true
): CrmCompanyResponse {
  return {
    id: company.id,
    teamId: company.teamId,
    name: company.name,
    description: company.description,
    domains: company.domains.map((entry) => ({
      id: entry.id,
      companyId: company.id,
      domain: entry.domain,
      createdAt: entry.createdAt,
    })),
    emailSync: company.emailSync,
    hidden: company.hidden,
    contacts: includeContacts
      ? companyContacts(store, company.id).map((contact) =>
          toContactResponse(store, contact)
        )
      : [],
    createdAt: company.createdAt,
    updatedAt: company.updatedAt,
  };
}

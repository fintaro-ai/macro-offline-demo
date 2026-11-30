/**
 * CRM companies and contacts as Soup entities (the Customers lists, record
 * headers, mentions and pickers), plus the CRM filters that cross entity
 * types: `crmAssociation` (Sales tasks, notes, calls, email) and the
 * CRM-scoped email of a record (`ecd`/`eca`).
 */
import { SYSTEM_PROPERTY_IDS } from '@property/constants';
import type { DemoGraphqlContext } from '../../../graphql/resolvers';
import {
  registerSoupEntity,
  type SoupEntity,
} from '../../../graphql/soup/entities';
import type { DemoStore } from '../../../store/store';
import {
  matchesPropertyLiteral,
  options,
  propertySortValue,
  referenceIds,
  selectIds,
  valueOf,
} from '../../tasks-projects-databases/properties';
import {
  type CrmCompanyRow,
  type CrmContactRow,
  companiesTable,
  companyDomains,
  contactHidden,
  domainOf,
  liveCompanies,
  liveContacts,
} from './model';
import { crmEntityProperties } from './properties';
import { pipelineEntriesFor } from './pipeline-entries';

function viewerPermission() {
  return { __typename: 'GraphqlAccessLevelPermission', accessLevel: 'OWNER' };
}

export function toSoupCompany(
  store: DemoStore,
  company: CrmCompanyRow
): SoupEntity {
  return {
    __typename: 'GraphqlSoupCrmCompany',
    id: company.id,
    entityType: 'CRM_COMPANY',
    displayName: company.name,
    cacheProjection: null,
    metadata: {
      __typename: 'GraphqlEntityMetadata',
      ownerId: company.teamId,
      ownerType: 'TEAM',
      parent: null,
      createdAt: company.createdAt,
      updatedAt: company.updatedAt,
      viewedAt: company.viewedAt,
      deletedAt: null,
    },
    teamId: company.teamId,
    name: company.name,
    description: company.description,
    emailSync: company.emailSync,
    hidden: company.hidden,
    createdAt: company.createdAt,
    updatedAt: company.updatedAt,
    viewedAt: company.viewedAt,
    domains: companyDomains(company),
    properties: () => crmEntityProperties(store, company.id),
    notifications: [],
    isFavorited: false,
    viewerPermission: viewerPermission(),
    activity: [],
    pipelineEntries: () => pipelineEntriesFor(store, company.id, 'company'),
    frecencyScore: null,
  };
}

export function toSoupContact(
  store: DemoStore,
  contact: CrmContactRow
): SoupEntity {
  const company = contact.companyId
    ? companiesTable(store).get(contact.companyId)
    : undefined;
  const email = contact.emails[0] ?? null;
  return {
    __typename: 'GraphqlSoupCrmContact',
    id: contact.id,
    entityType: 'CRM_CONTACT',
    displayName: contact.name ?? email,
    cacheProjection: null,
    metadata: {
      __typename: 'GraphqlEntityMetadata',
      ownerId: contact.teamId,
      ownerType: 'TEAM',
      parent: null,
      createdAt: contact.createdAt,
      updatedAt: contact.updatedAt,
      viewedAt: contact.viewedAt,
      deletedAt: null,
    },
    teamId: contact.teamId,
    parentCompanyId: company?.id ?? null,
    parentCompanyName: company?.name ?? null,
    emailAddress: email,
    companyId: company?.id ?? '00000000-0000-0000-0000-000000000000',
    companyName: company?.name ?? '',
    email: email ?? '',
    name: contact.name,
    hidden: contactHidden(store, contact),
    firstInteraction: contact.firstInteraction,
    lastInteraction: contact.lastInteraction,
    createdAt: contact.createdAt,
    updatedAt: contact.updatedAt,
    viewedAt: contact.viewedAt,
    properties: () => crmEntityProperties(store, contact.id),
    notifications: [],
    isFavorited: false,
    viewerPermission: viewerPermission(),
    activity: [],
    pipelineEntries: () => pipelineEntriesFor(store, contact.id, 'contact'),
    frecencyScore: null,
  };
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

function propertyGroupKeys(
  store: DemoStore,
  entityId: string,
  definitionId: string | null | undefined
): string[] {
  if (!definitionId) return [];
  const value = valueOf(store, entityId, definitionId);
  const selected = selectIds(value);
  if (selected.length) return selected;
  return referenceIds(value);
}

function propertyGroupLabel(
  store: DemoStore,
  key: string
): string | null | undefined {
  const option = options(store).get(key);
  if (option) return option.value.string ?? String(option.value.number ?? '');
  return undefined;
}

function propertyGroupOrder(store: DemoStore, key: string): number | undefined {
  return options(store).get(key)?.displayOrder;
}

registerSoupEntity('CRM_COMPANY', {
  filterKey: 'crmCompanyFilter',
  list: (context) =>
    liveCompanies(context.store).map((company) =>
      toSoupCompany(context.store, company)
    ),
  literals: {
    hidden: (entity, value) => entity.hidden === value,
    property: (entity, value, context) =>
      matchesPropertyLiteral(context.store, entity.id, 'COMPANY', value),
  },
  sortValue: (entity, method, context, definitionId) => {
    if (method === 'PROPERTY') {
      return propertySortValue(context.store, entity.id, definitionId);
    }
    return undefined;
  },
  groupKeys: (entity, groupBy, context) =>
    groupBy.field === 'PROPERTY'
      ? propertyGroupKeys(context.store, entity.id, groupBy.propertyDefinitionId)
      : [],
  groupLabel: (key, groupBy, context) =>
    groupBy.field === 'PROPERTY' ? propertyGroupLabel(context.store, key) : undefined,
  groupOrder: (key, groupBy, context) =>
    groupBy.field === 'PROPERTY' ? propertyGroupOrder(context.store, key) : undefined,
});

registerSoupEntity('CRM_CONTACT', {
  filterKey: 'crmContactFilter',
  optIn: true,
  list: (context) =>
    liveContacts(context.store).map((contact) =>
      toSoupContact(context.store, contact)
    ),
  literals: {
    include: (_entity, value) => value === true,
    hidden: (entity, value) => entity.hidden === value,
    teamId: (entity, value) => entity.teamId === value,
    companyId: (entity, value) => entity.parentCompanyId === value,
    email: (entity, value) =>
      typeof entity.emailAddress === 'string' &&
      entity.emailAddress.toLowerCase() === String(value).toLowerCase(),
    search: (entity, value) => {
      const query = normalize(String(value)).trim();
      if (!query) return true;
      return [entity.name, entity.emailAddress, entity.parentCompanyName].some(
        (field) => typeof field === 'string' && normalize(field).includes(query)
      );
    },
    property: (entity, value, context) =>
      matchesPropertyLiteral(context.store, entity.id, 'CONTACT', value),
  },
  sortValue: (entity, method, context, definitionId) => {
    if (method === 'PROPERTY') {
      return propertySortValue(context.store, entity.id, definitionId);
    }
    return undefined;
  },
  groupKeys: (entity, groupBy, context) =>
    groupBy.field === 'PROPERTY'
      ? propertyGroupKeys(context.store, entity.id, groupBy.propertyDefinitionId)
      : [],
  groupLabel: (key, groupBy, context) =>
    groupBy.field === 'PROPERTY' ? propertyGroupLabel(context.store, key) : undefined,
  groupOrder: (key, groupBy, context) =>
    groupBy.field === 'PROPERTY' ? propertyGroupOrder(context.store, key) : undefined,
});

// --- CRM association across entity types -----------------------------------

/** Words that name a company in titles (`Angebot Donautal – …`). */
const LEGAL_FORMS =
  /\s+(GmbH|AG|KG|OG|eG|e\.U\.|mbH|SE|& Co\.? KG|Service GmbH)$/u;

function companyTerms(company: CrmCompanyRow): string[] {
  const plain = company.name.replace(LEGAL_FORMS, '').trim();
  const terms = new Set([normalize(plain)]);
  const words = plain.split(/\s+/);
  const generic = new Set([
    'brauerei',
    'baeckerei',
    'bäckerei',
    'kanzlei',
    'praxisgemeinschaft',
    'stadtwerke',
    'gebaeudetechnik',
    'gebäudetechnik',
    'druckerei',
    'rechenzentrum',
    'kühltechnik',
    'kuehltechnik',
  ]);
  const distinctive = words.find(
    (word) => word.length >= 5 && !generic.has(normalize(word))
  );
  if (distinctive) terms.add(normalize(distinctive));
  return [...terms].filter((term) => term.length >= 5);
}

function textOf(entity: SoupEntity): string {
  const parts = [entity.displayName, entity.name, entity.subject, entity.title];
  return normalize(
    parts.filter((part): part is string => typeof part === 'string').join(' ')
  );
}

function referencedIds(store: DemoStore, entityId: string, definitionId: string) {
  return referenceIds(valueOf(store, entityId, definitionId));
}

/** Addresses on an email thread, when the entity is one. */
function emailAddresses(entity: SoupEntity, context: DemoGraphqlContext): string[] {
  const addresses = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value === 'string' && value.includes('@')) {
      addresses.add(value.toLowerCase());
    }
  };
  add(entity.senderEmail);
  for (const field of ['senders', 'participants', 'participantEmails']) {
    const raw = entity[field];
    const value =
      typeof raw === 'function' ? raw.call(entity, {}, context, undefined) : raw;
    if (!Array.isArray(value)) continue;
    for (const entry of value) {
      if (typeof entry === 'string') add(entry);
      else if (entry && typeof entry === 'object' && 'email' in entry) {
        add((entry as { email?: unknown }).email);
      }
    }
  }
  return [...addresses];
}

function contactsOfCompany(store: DemoStore, companyId: string): CrmContactRow[] {
  return liveContacts(store).filter((contact) => contact.companyId === companyId);
}

function associatedWithCompany(
  entity: SoupEntity,
  company: CrmCompanyRow,
  context: DemoGraphqlContext
): boolean {
  const store = context.store;
  if (referencedIds(store, entity.id, SYSTEM_PROPERTY_IDS.COMPANIES).includes(company.id)) {
    return true;
  }
  const contactIds = new Set(contactsOfCompany(store, company.id).map((contact) => contact.id));
  if (
    referencedIds(store, entity.id, SYSTEM_PROPERTY_IDS.CONTACTS).some((id) =>
      contactIds.has(id)
    )
  ) {
    return true;
  }
  if (entity.entityType === 'EMAIL_THREAD') {
    const domains = new Set(companyDomains(company));
    return emailAddresses(entity, context).some((address) =>
      domains.has(domainOf(address))
    );
  }
  const text = textOf(entity);
  return companyTerms(company).some((term) => text.includes(term));
}

function associatedWithContact(
  entity: SoupEntity,
  contact: CrmContactRow,
  context: DemoGraphqlContext
): boolean {
  const store = context.store;
  if (referencedIds(store, entity.id, SYSTEM_PROPERTY_IDS.CONTACTS).includes(contact.id)) {
    return true;
  }
  if (entity.entityType === 'EMAIL_THREAD') {
    const emails = new Set(contact.emails);
    return emailAddresses(entity, context).some((address) => emails.has(address));
  }
  if (!contact.name) return false;
  return textOf(entity).includes(normalize(contact.name));
}

/** Entities of other types the association filter can name. */
const ASSOCIABLE = new Set([
  'DOCUMENT',
  'EMAIL_THREAD',
  'CALL',
  'CHANNEL_MESSAGE',
  'CALENDAR_EVENT',
  'FOREIGN_ENTITY',
  'CHAT',
  'PROJECT',
]);

export function matchesCrmAssociation(
  entity: SoupEntity,
  association: Record<string, unknown>,
  context: DemoGraphqlContext
): boolean {
  if (entity.entityType === 'CRM_COMPANY' || entity.entityType === 'CRM_CONTACT') {
    return false;
  }
  if (!ASSOCIABLE.has(entity.entityType)) return false;
  const store = context.store;
  if (typeof association.company === 'string') {
    const company = companiesTable(store).get(association.company);
    return company ? associatedWithCompany(entity, company, context) : false;
  }
  if (typeof association.contact === 'string') {
    const contact = liveContacts(store).find((row) => row.id === association.contact);
    return contact ? associatedWithContact(entity, contact, context) : false;
  }
  if (association.activity) {
    return liveCompanies(store).some(
      (company) => !company.hidden && associatedWithCompany(entity, company, context)
    );
  }
  return true;
}

/** A record's email (`ecd` domains / `eca` addresses), outside excluded domains. */
export function matchesEmailScope(
  entity: SoupEntity,
  scope: { addresses?: readonly string[]; domains?: readonly string[] },
  context: DemoGraphqlContext
): boolean {
  if (entity.entityType !== 'EMAIL_THREAD') return false;
  const addresses = emailAddresses(entity, context);
  const domains = new Set((scope.domains ?? []).map((domain) => domain.toLowerCase()));
  const wanted = new Set((scope.addresses ?? []).map((address) => address.toLowerCase()));
  return addresses.some(
    (address) => wanted.has(address) || domains.has(domainOf(address))
  );
}

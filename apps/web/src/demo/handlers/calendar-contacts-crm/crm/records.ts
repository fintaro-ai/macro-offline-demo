/**
 * CRM companies and contacts on `/dss/crm/…` and their GraphQL mutations:
 * reading a record, creating, renaming, archiving, email sync, addresses,
 * phones, the company link, previews and merges.
 */
import { GraphQLError } from 'graphql';
import type { CrmContactDetailResponse } from '@service-storage/generated/schemas/crmContactDetailResponse';
import type { CrmPreviews } from '@service-storage/generated/schemas/crmPreviews';
import type { MergePreview } from '@service-storage/generated/schemas/mergePreview';
import type { MergePreviewRequest } from '@service-storage/generated/schemas/mergePreviewRequest';
import { registerResolvers } from '../../../graphql/resolvers';
import { registerSoupCrossFilter } from '../../../graphql/soup/filter';
import { status } from '../../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../../runtime/router';
import { ids } from '../../../store/ids';
import type { DemoStore } from '../../../store/store';
import { registerDirectorySource } from '../contacts/directory';
import { viewerOf } from '../shared/people';
import {
  CRM_TEAM_ID,
  type CrmCompanyRow,
  type CrmContactRow,
  companiesTable,
  companyContacts,
  companyForEmail,
  contactHidden,
  contactsTable,
  domainOf,
  isPersonalEmail,
  liveContacts,
  PERSONAL_PROVIDERS,
  toCompanyResponse,
  toContactResponse,
} from './model';
import {
  matchesCrmAssociation,
  matchesEmailScope,
  toSoupCompany,
  toSoupContact,
} from './soup';

function now(): string {
  return new Date().toISOString();
}

function badRequest(message: string) {
  return status(400, { code: 'BAD_REQUEST', message });
}

function notFound() {
  return status(404, { code: 'NOT_FOUND', message: 'Not found' });
}

function normalizeDomain(raw: string): string | undefined {
  const domain = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) return undefined;
  return domain;
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function soupUpdated(item: unknown) {
  return {
    __typename: 'GraphqlMutationSuccess',
    effects: [{ __typename: 'SoupUpdated', item }],
  };
}

function mutationError(errorCode: string, message: string) {
  return { __typename: 'GraphqlMutationError', errorCode, message };
}

// --- writes shared by REST and GraphQL ---------------------------------------

export function createCompany(
  store: DemoStore,
  input: { name: string; domain?: string | null }
): CrmCompanyRow | { error: string } {
  const name = input.name.trim();
  if (!name) return { error: 'A company needs a name.' };
  let domain: string | undefined;
  if (input.domain) {
    domain = normalizeDomain(input.domain);
    if (!domain) return { error: 'Enter a domain such as firma.at.' };
    if (PERSONAL_PROVIDERS.has(domain)) {
      return { error: 'Personal email providers cannot be a company domain.' };
    }
    const existing = companyForEmail(store, `x@${domain}`);
    if (existing) return existing;
  }
  const at = now();
  const id = ids.fresh();
  const row: CrmCompanyRow = {
    id,
    key: id,
    teamId: CRM_TEAM_ID,
    name,
    description: null,
    domains: domain ? [{ id: ids.fresh(), domain, createdAt: at }] : [],
    emailSync: true,
    hidden: false,
    city: '',
    country: 'AT',
    industry: '',
    stage: null,
    ownerId: viewerOf(store)?.userId ?? null,
    revenue: null,
    lastInteraction: at,
    createdAt: at,
    updatedAt: at,
    viewedAt: at,
  };
  companiesTable(store).insert(row);
  if (domain) {
    // Contacts already on the domain join the new company.
    for (const contact of liveContacts(store)) {
      if (!contact.companyId && contact.emails.some((email) => domainOf(email) === domain)) {
        contactsTable(store).update(contact.id, { companyId: id, updatedAt: at });
      }
    }
  }
  return row;
}

export function createContact(
  store: DemoStore,
  input: { name: string; email?: string | null; companyId?: string | null }
): CrmContactRow | { error: string } {
  const name = input.name.trim();
  const email = input.email?.trim().toLowerCase() || undefined;
  if (!name && !email) return { error: 'A contact needs a name or an email.' };
  if (email && !isEmail(email)) return { error: 'Enter a valid email address.' };
  if (email) {
    const existing = liveContacts(store).find((contact) => contact.emails.includes(email));
    if (existing) return existing;
  }
  let companyId = input.companyId ?? null;
  if (companyId && !companiesTable(store).get(companyId)) {
    return { error: 'That company does not exist.' };
  }
  if (!companyId && email) companyId = companyForEmail(store, email)?.id ?? null;
  const at = now();
  const row: CrmContactRow = {
    id: ids.fresh(),
    teamId: CRM_TEAM_ID,
    companyId,
    name: name || null,
    emails: email ? [email] : [],
    phones: [],
    position: null,
    hidden: false,
    firstInteraction: at,
    lastInteraction: at,
    createdAt: at,
    updatedAt: at,
    viewedAt: at,
  };
  contactsTable(store).insert(row);
  if (companyId) companiesTable(store).update(companyId, { updatedAt: at });
  return row;
}

function setCompanyHidden(store: DemoStore, company: CrmCompanyRow, hidden: boolean) {
  const at = now();
  companiesTable(store).update(company.id, {
    hidden,
    // Archiving stops email sync; restoring leaves it off until turned on.
    emailSync: hidden ? false : company.emailSync,
    updatedAt: at,
  });
  for (const contact of companyContacts(store, company.id)) {
    contactsTable(store).update(contact.id, { hidden, updatedAt: at });
  }
}

function editDomain(
  store: DemoStore,
  company: CrmCompanyRow,
  raw: string,
  change: 'ADD' | 'REMOVE'
): CrmCompanyRow | { error: string } {
  const domain = normalizeDomain(raw);
  if (!domain) return { error: 'Enter a domain such as firma.at.' };
  if (change === 'REMOVE') {
    return companiesTable(store).update(company.id, {
      domains: company.domains.filter((entry) => entry.domain !== domain),
      updatedAt: now(),
    })!;
  }
  if (PERSONAL_PROVIDERS.has(domain)) {
    return { error: 'Personal email providers cannot be a company domain.' };
  }
  const owner = companyForEmail(store, `x@${domain}`);
  if (owner && owner.id !== company.id) {
    return { error: `${domain} already belongs to ${owner.name}.` };
  }
  if (company.domains.some((entry) => entry.domain === domain)) return company;
  return companiesTable(store).update(company.id, {
    domains: [...company.domains, { id: ids.fresh(), domain, createdAt: now() }],
    updatedAt: now(),
  })!;
}

function previews(store: DemoStore, body: { companyIds?: string[]; contactIds?: string[] }): CrmPreviews {
  return {
    companies: (body.companyIds ?? []).flatMap((id) => {
      const company = companiesTable(store).get(id);
      if (!company) return [];
      return [
        {
          id,
          name: company.name,
          primaryDomain: company.domains[0]?.domain ?? null,
          updatedAt: company.updatedAt,
          ...(company.mergedInto ? { mergedInto: company.mergedInto } : {}),
        },
      ];
    }),
    contacts: (body.contactIds ?? []).flatMap((id) => {
      const contact = contactsTable(store).get(id);
      if (!contact) return [];
      return [
        {
          id,
          name: contact.name,
          email: contact.emails[0] ?? null,
          updatedAt: contact.updatedAt,
          ...(contact.mergedInto ? { mergedInto: contact.mergedInto } : {}),
        },
      ];
    }),
  };
}

function mergeRevision(survivorId: string, sourceIds: readonly string[]): string {
  return ids.uuid(`crm-merge:${survivorId}:${[...sourceIds].sort().join(',')}`);
}

function mergePreview(store: DemoStore, request: MergePreviewRequest): MergePreview | undefined {
  const isCompany = request.recordType === 'company';
  const name = (id: string) =>
    isCompany
      ? companiesTable(store).get(id)?.name
      : (contactsTable(store).get(id)?.name ?? contactsTable(store).get(id)?.emails[0]);
  const survivorName = name(request.survivorId);
  if (!survivorName) return undefined;
  const sources = request.sourceIds.flatMap((id) => {
    const sourceName = name(id);
    return sourceName ? [{ id, name: sourceName }] : [];
  });
  const movedContacts = isCompany
    ? request.sourceIds.reduce(
        (total, id) => total + companyContacts(store, id).length,
        0
      )
    : 0;
  return {
    recordType: request.recordType,
    survivor: { id: request.survivorId, name: survivorName },
    sources,
    conflicts: [],
    identifiers: isCompany
      ? [request.survivorId, ...request.sourceIds].flatMap(
          (id) => companiesTable(store).get(id)?.domains.map((entry) => entry.domain) ?? []
        )
      : [request.survivorId, ...request.sourceIds].flatMap(
          (id) => contactsTable(store).get(id)?.emails ?? []
        ),
    emailSync: { keptOut: [], survivorSyncs: true },
    moves: { contacts: movedContacts, discussionMessages: 0, pipelineEntries: 0, references: 0 },
    revision: mergeRevision(request.survivorId, request.sourceIds),
    sharedPipelines: [],
    sharingRules: null,
    blocked: null,
  };
}

function commitMerge(
  store: DemoStore,
  recordType: string,
  survivorId: string,
  sourceIds: readonly string[]
): { mergeId: string; mergedIds: string[] } | undefined {
  const at = now();
  if (recordType === 'COMPANY' || recordType === 'company') {
    const survivor = companiesTable(store).get(survivorId);
    if (!survivor) return undefined;
    const domains = [...survivor.domains];
    for (const id of sourceIds) {
      const source = companiesTable(store).get(id);
      if (!source || id === survivorId) continue;
      for (const entry of source.domains) {
        if (!domains.some((existing) => existing.domain === entry.domain)) domains.push(entry);
      }
      for (const contact of companyContacts(store, id)) {
        contactsTable(store).update(contact.id, { companyId: survivorId, updatedAt: at });
      }
      companiesTable(store).update(id, { mergedInto: survivorId, domains: [], updatedAt: at });
    }
    companiesTable(store).update(survivorId, { domains, updatedAt: at });
  } else {
    const survivor = contactsTable(store).get(survivorId);
    if (!survivor) return undefined;
    const emails = [...survivor.emails];
    for (const id of sourceIds) {
      const source = contactsTable(store).get(id);
      if (!source || id === survivorId) continue;
      for (const email of source.emails) if (!emails.includes(email)) emails.push(email);
      contactsTable(store).update(id, { mergedInto: survivorId, updatedAt: at });
    }
    contactsTable(store).update(survivorId, { emails, updatedAt: at });
  }
  return { mergeId: ids.fresh(), mergedIds: [...sourceIds] };
}

// --- REST ----------------------------------------------------------------------

function contactOr404(ctx: DemoCtx): CrmContactRow | undefined {
  const contact = contactsTable(ctx.store).get(ctx.params.id ?? '');
  return contact && !contact.mergedInto ? contact : undefined;
}

function contactDetail(store: DemoStore, contact: CrmContactRow): CrmContactDetailResponse {
  const company = contact.companyId ? companiesTable(store).get(contact.companyId) : undefined;
  return {
    ...toContactResponse(store, contact),
    company: company
      ? {
          id: company.id,
          name: company.name,
          domain: company.domains[0]?.domain ?? null,
          hidden: company.hidden,
        }
      : null,
  };
}

defineRoutes(
  'dss',
  (r) => {
    r.post('/crm/companies', async (ctx) => {
      const body = await ctx.json<{ name?: string; domain?: string | null }>();
      const created = createCompany(ctx.store, { name: body?.name ?? '', domain: body?.domain });
      if ('error' in created) return badRequest(created.error);
      return toCompanyResponse(ctx.store, created, false);
    });

    r.get('/crm/companies/:id', (ctx) => {
      const company = companiesTable(ctx.store).get(ctx.params.id ?? '');
      if (!company || company.mergedInto) return notFound();
      return toCompanyResponse(
        ctx.store,
        company,
        ctx.query.get('includeContacts') !== 'false'
      );
    });

    r.get('/crm/companies/:id/contacts', (ctx) => {
      const company = companiesTable(ctx.store).get(ctx.params.id ?? '');
      if (!company) return notFound();
      return companyContacts(ctx.store, company.id).map((contact) =>
        toContactResponse(ctx.store, contact)
      );
    });

    r.get('/crm/companies/:id/contacts/page', (ctx) => {
      const company = companiesTable(ctx.store).get(ctx.params.id ?? '');
      if (!company) return notFound();
      const archived = ctx.query.get('archived') === 'true';
      const query = (ctx.query.get('query') ?? '').trim().toLowerCase();
      const limit = Math.min(Math.max(Number(ctx.query.get('limit')) || 50, 1), 200);
      const offset = Math.max(Number(ctx.query.get('cursor')) || 0, 0);
      const matching = companyContacts(ctx.store, company.id, { archived }).filter(
        (contact) =>
          !query ||
          (contact.name ?? '').toLowerCase().includes(query) ||
          contact.emails.some((email) => email.includes(query))
      );
      const page = matching.slice(offset, offset + limit);
      return {
        contacts: page.map((contact) => toContactResponse(ctx.store, contact)),
        nextCursor: offset + limit < matching.length ? String(offset + limit) : null,
      };
    });

    r.post('/crm/companies/:id/contacts', async (ctx) => {
      const company = companiesTable(ctx.store).get(ctx.params.id ?? '');
      if (!company) return notFound();
      const body = await ctx.json<{ name?: string; email?: string | null }>();
      const created = createContact(ctx.store, {
        name: body?.name ?? '',
        email: body?.email,
        companyId: company.id,
      });
      if ('error' in created) return badRequest(created.error);
      return toContactResponse(ctx.store, created);
    });

    r.put('/crm/companies/:id/hidden', async (ctx) => {
      const company = companiesTable(ctx.store).get(ctx.params.id ?? '');
      if (!company) return notFound();
      const body = await ctx.json<{ hidden?: boolean }>();
      setCompanyHidden(ctx.store, company, body?.hidden ?? true);
      return toCompanyResponse(ctx.store, companiesTable(ctx.store).get(company.id)!, false);
    });

    r.put('/crm/companies/:id/email-sync', async (ctx) => {
      const company = companiesTable(ctx.store).get(ctx.params.id ?? '');
      if (!company) return notFound();
      const body = await ctx.json<{ email_sync?: boolean }>();
      if (company.hidden && body?.email_sync) {
        return badRequest('Restore the company before syncing its email.');
      }
      companiesTable(ctx.store).update(company.id, {
        emailSync: body?.email_sync ?? true,
        updatedAt: now(),
      });
      return toCompanyResponse(ctx.store, companiesTable(ctx.store).get(company.id)!, false);
    });

    r.put('/crm/companies/:id/name', async (ctx) => {
      const company = companiesTable(ctx.store).get(ctx.params.id ?? '');
      if (!company) return notFound();
      const body = await ctx.json<{ name?: string }>();
      if (!body?.name?.trim()) return badRequest('A company needs a name.');
      companiesTable(ctx.store).update(company.id, { name: body.name.trim(), updatedAt: now() });
      return undefined;
    });

    r.put('/crm/companies/:id/domains', async (ctx) => {
      const company = companiesTable(ctx.store).get(ctx.params.id ?? '');
      if (!company) return notFound();
      const body = await ctx.json<{ domain?: string }>();
      const result = editDomain(ctx.store, company, body?.domain ?? '', 'ADD');
      if ('error' in result) return badRequest(result.error);
      return toCompanyResponse(ctx.store, result, false);
    });

    r.delete('/crm/companies/:id/domains', async (ctx) => {
      const company = companiesTable(ctx.store).get(ctx.params.id ?? '');
      if (!company) return notFound();
      const body = await ctx.json<{ domain?: string }>();
      const result = editDomain(ctx.store, company, body?.domain ?? '', 'REMOVE');
      if ('error' in result) return badRequest(result.error);
      return toCompanyResponse(ctx.store, result, false);
    });

    r.get('/crm/contacts', (ctx) => {
      const query = (ctx.query.get('query') ?? '').trim().toLowerCase();
      const limit = Math.min(Math.max(Number(ctx.query.get('limit')) || 20, 1), 100);
      return {
        contacts: liveContacts(ctx.store)
          .filter(
            (contact) =>
              !contactHidden(ctx.store, contact) &&
              (!query ||
                (contact.name ?? '').toLowerCase().includes(query) ||
                contact.emails.some((email) => email.includes(query)))
          )
          .slice(0, limit)
          .map((contact) => toContactResponse(ctx.store, contact)),
      };
    });

    r.post('/crm/contacts', async (ctx) => {
      const body = await ctx.json<{ name?: string; email?: string | null; companyId?: string | null }>();
      const created = createContact(ctx.store, {
        name: body?.name ?? '',
        email: body?.email,
        companyId: body?.companyId ?? ctx.query.get('companyId'),
      });
      if ('error' in created) return badRequest(created.error);
      return toContactResponse(ctx.store, created);
    });

    r.get('/crm/contacts/by-email', (ctx) => {
      const email = (ctx.query.get('email') ?? '').trim().toLowerCase();
      const contact = liveContacts(ctx.store).find((row) => row.emails.includes(email));
      return contact ? { contact: toContactResponse(ctx.store, contact) } : {};
    });

    r.get('/crm/contacts/:id', (ctx) => {
      const contact = contactOr404(ctx);
      return contact ? contactDetail(ctx.store, contact) : notFound();
    });

    r.put('/crm/contacts/:id/name', async (ctx) => {
      const contact = contactOr404(ctx);
      if (!contact) return notFound();
      const body = await ctx.json<{ name?: string }>();
      if (!body?.name?.trim()) return badRequest('A contact needs a name.');
      contactsTable(ctx.store).update(contact.id, { name: body.name.trim(), updatedAt: now() });
      return undefined;
    });

    r.put('/crm/contacts/:id/email', async (ctx) => {
      const contact = contactOr404(ctx);
      if (!contact) return notFound();
      const body = await ctx.json<{ email?: string }>();
      const email = body?.email?.trim().toLowerCase() ?? '';
      if (!isEmail(email)) return badRequest('Enter a valid email address.');
      const emails = [email, ...contact.emails.filter((entry) => entry !== email)];
      const updated = contactsTable(ctx.store).update(contact.id, { emails, updatedAt: now() })!;
      return toContactResponse(ctx.store, updated);
    });

    r.put('/crm/contacts/:id/emails', async (ctx) => {
      const contact = contactOr404(ctx);
      if (!contact) return notFound();
      const body = await ctx.json<{ email?: string }>();
      const email = body?.email?.trim().toLowerCase() ?? '';
      if (!isEmail(email)) return badRequest('Enter a valid email address.');
      const other = liveContacts(ctx.store).find(
        (row) => row.id !== contact.id && row.emails.includes(email)
      );
      if (other) return badRequest(`${email} belongs to ${other.name ?? email}.`);
      if (contact.emails.length >= 10) return badRequest('A contact holds up to ten addresses.');
      const emails = contact.emails.includes(email) ? contact.emails : [...contact.emails, email];
      const updated = contactsTable(ctx.store).update(contact.id, { emails, updatedAt: now() })!;
      return toContactResponse(ctx.store, updated);
    });

    r.delete('/crm/contacts/:id/emails', async (ctx) => {
      const contact = contactOr404(ctx);
      if (!contact) return notFound();
      const body = await ctx.json<{ email?: string }>();
      const email = body?.email?.trim().toLowerCase() ?? '';
      const company = contact.companyId ? companiesTable(ctx.store).get(contact.companyId) : undefined;
      const companyDomain = company?.domains.some((entry) => entry.domain === domainOf(email));
      const onDomain = contact.emails.filter((entry) =>
        company?.domains.some((domain) => domain.domain === domainOf(entry))
      );
      if (companyDomain && onDomain.length <= 1) {
        return badRequest('The address on the company domain keeps the contact at the company.');
      }
      const updated = contactsTable(ctx.store).update(contact.id, {
        emails: contact.emails.filter((entry) => entry !== email),
        updatedAt: now(),
      })!;
      return toContactResponse(ctx.store, updated);
    });

    r.put('/crm/contacts/:id/company', async (ctx) => {
      const contact = contactOr404(ctx);
      if (!contact) return notFound();
      const body = await ctx.json<{ companyId?: string }>();
      const company = companiesTable(ctx.store).get(body?.companyId ?? '');
      if (!company) return badRequest('That company does not exist.');
      const primary = contact.emails[0];
      if (primary && !isPersonalEmail(primary) && contact.companyId) {
        const current = companiesTable(ctx.store).get(contact.companyId);
        if (current?.domains.some((entry) => entry.domain === domainOf(primary))) {
          return badRequest('An address on the company domain keeps the contact at its company.');
        }
      }
      const updated = contactsTable(ctx.store).update(contact.id, {
        companyId: company.id,
        updatedAt: now(),
      })!;
      return toContactResponse(ctx.store, updated);
    });

    r.delete('/crm/contacts/:id/company', (ctx) => {
      const contact = contactOr404(ctx);
      if (!contact) return notFound();
      const response = toContactResponse(ctx.store, contact);
      if (response.companyDomain) {
        return badRequest('An address on the company domain keeps the contact at its company.');
      }
      const updated = contactsTable(ctx.store).update(contact.id, {
        companyId: null,
        updatedAt: now(),
      })!;
      return toContactResponse(ctx.store, updated);
    });

    r.get('/crm/contacts/:id/phones', (ctx) => {
      const contact = contactOr404(ctx);
      return contact ? { phones: contact.phones } : notFound();
    });

    r.put('/crm/contacts/:id/phones', async (ctx) => {
      const contact = contactOr404(ctx);
      if (!contact) return notFound();
      const body = await ctx.json<{ phones?: string[] }>();
      const phones = (body?.phones ?? []).map((phone) => phone.trim()).filter(Boolean);
      if (phones.length > 10) return badRequest('A contact holds up to ten numbers.');
      if (phones.some((phone) => !/^\+?[\d\s()/.-]{6,}$/.test(phone))) {
        return badRequest('Enter phone numbers with their country code.');
      }
      const kept = phones.map(
        (phone) =>
          contact.phones.find((entry) => entry.phone === phone) ?? {
            phone,
            source: 'manual' as const,
          }
      );
      contactsTable(ctx.store).update(contact.id, { phones: kept, updatedAt: now() });
      return { phones: kept };
    });

    r.put('/crm/contacts/:id/hidden', async (ctx) => {
      const contact = contactOr404(ctx);
      if (!contact) return notFound();
      const body = await ctx.json<{ hidden?: boolean }>();
      const hidden = body?.hidden ?? true;
      const company = contact.companyId ? companiesTable(ctx.store).get(contact.companyId) : undefined;
      if (!hidden && company?.hidden) {
        return badRequest('Restore the company before restoring this person.');
      }
      contactsTable(ctx.store).update(contact.id, { hidden, updatedAt: now() });
      return undefined;
    });

    r.post('/crm/previews', async (ctx) => {
      const body = await ctx.json<{ companyIds?: string[]; contactIds?: string[] }>();
      return previews(ctx.store, body ?? {});
    });

    r.post('/crm/merges/preview', async (ctx) => {
      const body = await ctx.json<MergePreviewRequest>();
      if (!body?.survivorId || !body.sourceIds?.length) return badRequest('Choose records to merge.');
      return mergePreview(ctx.store, body) ?? notFound();
    });

    r.post('/crm/merges', async (ctx) => {
      const body = await ctx.json<MergePreviewRequest & { revision?: string }>();
      if (!body?.survivorId) return badRequest('Choose records to merge.');
      const outcome = commitMerge(ctx.store, body.recordType, body.survivorId, body.sourceIds ?? []);
      if (!outcome) return notFound();
      return {
        mergeId: outcome.mergeId,
        mergedIds: outcome.mergedIds,
        recordType: body.recordType,
        survivorId: body.survivorId,
        committedAt: now(),
      };
    });
  },
  'calendar-contacts-crm'
);

// --- GraphQL -------------------------------------------------------------------

registerResolvers(
  {
    Mutation: {
      createCrmCompany: (_source, args, context) => {
        const input = args.input as { name: string; domain?: string | null };
        const domain = input.domain?.trim().toLowerCase();
        if (domain && companyForEmail(context.store, `x@${domain}`)) {
          // The CSV import counts these as already there.
          throw new GraphQLError('A company with this domain exists.', {
            extensions: { code: 'CONFLICT' },
          });
        }
        const created = createCompany(context.store, input);
        if ('error' in created) {
          return { recordId: '', result: mutationError('INVALID_INPUT', created.error) };
        }
        return {
          recordId: created.id,
          result: soupUpdated(toSoupCompany(context.store, created)),
        };
      },
      createCrmContact: (_source, args, context) => {
        const input = args.input as { name: string; email?: string | null; companyId?: string | null };
        const created = createContact(context.store, input);
        if ('error' in created) {
          return { recordId: '', result: mutationError('INVALID_INPUT', created.error) };
        }
        return {
          recordId: created.id,
          result: soupUpdated(toSoupContact(context.store, created)),
        };
      },
      renameCrmCompany: (_source, args, context) => {
        const input = args.input as { companyId: string; name: string };
        const company = companiesTable(context.store).get(input.companyId);
        if (!company || !input.name.trim()) {
          return {
            companyId: input.companyId,
            domains: null,
            result: mutationError('NOT_FOUND', 'Company not found'),
          };
        }
        const updated = companiesTable(context.store).update(company.id, {
          name: input.name.trim(),
          updatedAt: now(),
        })!;
        return {
          companyId: company.id,
          domains: null,
          result: soupUpdated(toSoupCompany(context.store, updated)),
        };
      },
      editCrmCompanyDomain: (_source, args, context) => {
        const input = args.input as { companyId: string; domain: string; change: 'ADD' | 'REMOVE' };
        const company = companiesTable(context.store).get(input.companyId);
        if (!company) {
          return { companyId: input.companyId, domains: null, result: mutationError('NOT_FOUND', 'Company not found') };
        }
        const result = editDomain(context.store, company, input.domain, input.change);
        if ('error' in result) {
          return { companyId: company.id, domains: null, result: mutationError('INVALID_INPUT', result.error) };
        }
        return {
          companyId: company.id,
          domains: result.domains.map((entry) => ({
            __typename: 'CrmCompanyDomain',
            id: entry.id,
            domain: entry.domain,
            createdAt: entry.createdAt,
          })),
          result: soupUpdated(toSoupCompany(context.store, result)),
        };
      },
      commitCrmMerge: (_source, args, context) => {
        const input = args.input as { recordType: string; survivorId: string; sourceIds: string[] };
        const outcome = commitMerge(context.store, input.recordType, input.survivorId, input.sourceIds);
        if (!outcome) {
          return {
            mergeId: '',
            survivorId: input.survivorId,
            mergedIds: [],
            result: mutationError('NOT_FOUND', 'Record not found'),
          };
        }
        const company = companiesTable(context.store).get(input.survivorId);
        const contact = contactsTable(context.store).get(input.survivorId);
        const item = company
          ? toSoupCompany(context.store, company)
          : contact
            ? toSoupContact(context.store, contact)
            : undefined;
        return {
          mergeId: outcome.mergeId,
          survivorId: input.survivorId,
          mergedIds: outcome.mergedIds,
          result: {
            __typename: 'GraphqlMutationSuccess',
            effects: [
              ...(item ? [{ __typename: 'SoupUpdated', item }] : []),
              ...outcome.mergedIds.map((entityId) => ({
                __typename: 'GraphqlCacheDeletion',
                graphqlTypeName: company ? 'GraphqlSoupCrmCompany' : 'GraphqlSoupCrmContact',
                entityId,
              })),
            ],
          },
        };
      },
    },
  },
  'calendar-contacts-crm'
);

// CRM association and CRM-scoped email apply to other domains' entities.
registerSoupCrossFilter((entity, filters, context) => {
  const association = filters?.crmAssociation;
  if (association && !matchesCrmAssociation(entity, association, context)) return false;
  if (context.soupEmailScope && !matchesEmailScope(entity, context.soupEmailScope, context)) {
    return false;
  }
  return true;
});

// Every CRM contact is someone the viewer can address.
registerDirectorySource((store) =>
  liveContacts(store).flatMap((contact) =>
    contact.emails.slice(0, 1).map((email) => ({ email, name: contact.name }))
  )
);

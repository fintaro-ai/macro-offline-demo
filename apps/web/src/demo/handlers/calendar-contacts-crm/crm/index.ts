import { registerSoupEntity } from '../../../graphql/soup/entities';
import { defineRoutes } from '../../../runtime/router';
import { status } from '../../../runtime/reply';
import { contactPhones, saveContactPhones } from './phones';
import './pipelines';
import { records } from './records';

const row = {
  hidden: false,
  viewedAt: null,
  properties: [],
  isFavorited: false,
  pipelineEntries: [],
};
function metadata(ownerId: string, createdAt: string, parentId?: string) {
  return {
    ownerId,
    ownerType: 'TEAM',
    createdAt,
    updatedAt: createdAt,
    viewedAt: null,
    deletedAt: null,
    parent: parentId ? { id: parentId, entityType: 'CRM_COMPANY' } : null,
  };
}
registerSoupEntity('CRM_COMPANY', {
  filterKey: 'crmCompanyFilter',
  list(ctx) {
    const data = records(ctx.store, ctx.viewerId);
    return data
      ? [...data.companies.values()].map((c) => ({
          ...row,
          __typename: 'GraphqlSoupCrmCompany',
          entityType: 'CRM_COMPANY',
          id: c.id,
          displayName: c.name,
          name: c.name,
          teamId: c.teamId,
          description: c.description,
          emailSync: c.emailSync,
          domains: c.domains.map((d) => d.domain),
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
          metadata: metadata(c.teamId, c.createdAt),
        }))
      : [];
  },
  literals: { id: (e, v) => e.id === v, hidden: (e, v) => e.hidden === v },
});
registerSoupEntity('CRM_CONTACT', {
  filterKey: 'crmContactFilter',
  optIn: true,
  list(ctx) {
    const data = records(ctx.store, ctx.viewerId);
    return data
      ? [...data.contacts.values()].map((c) => ({
          ...row,
          __typename: 'GraphqlSoupCrmContact',
          entityType: 'CRM_CONTACT',
          id: c.id,
          displayName: c.name,
          name: c.name,
          teamId: data.teamId,
          parentCompanyId: c.companyId,
          parentCompanyName: c.company?.name,
          companyId: c.companyId,
          companyName: c.company?.name,
          emailAddress: c.email,
          email: c.email,
          firstInteraction: c.firstInteraction,
          lastInteraction: c.lastInteraction,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
          metadata: metadata(data.teamId, c.createdAt, c.companyId ?? undefined),
        }))
      : [];
  },
  literals: {
    id: (e, v) => e.id === v,
    hidden: (e, v) => e.hidden === v,
    include: (_, v) => v === true,
    companyId: (e, v) => e.parentCompanyId === v,
    teamId: (e, v) => e.teamId === v,
    email: (e, v) => String(e.email ?? '').toLowerCase() === String(v).toLowerCase(),
    search: (e, v) =>
      (String(e.name) + ' ' + String(e.email))
        .toLowerCase()
        .includes(String(v).trim().toLowerCase()),
  },
});

defineRoutes(
  'dss',
  (r) => {
    r.get('/crm/companies/:companyId', (ctx) => {
      const company = records(ctx.store, ctx.store.session.userId)?.companies.get(
        ctx.params.companyId
      );
      if (!company) return status(404);
      return ctx.query.get('includeContacts') === 'false'
        ? { ...company, contacts: [] }
        : company;
    });
    r.get('/crm/companies/:companyId/contacts', (ctx) => {
      return (
        records(ctx.store, ctx.store.session.userId)?.companies.get(ctx.params.companyId)
          ?.contacts ?? status(404)
      );
    });
    r.get('/crm/companies/:companyId/contacts/page', (ctx) => {
      const company = records(ctx.store, ctx.store.session.userId)?.companies.get(
        ctx.params.companyId
      );
      if (!company) return status(404);
      const filter = (ctx.query.get('query') ?? '').trim().toLowerCase(),
        cursor = ctx.query.get('cursor');
      const visible = company.contacts
        .filter(
          (c) =>
            c.hidden === (ctx.query.get('archived') === 'true') &&
            (c.name + ' ' + c.email).toLowerCase().includes(filter)
        )
        .sort((a, b) => a.id.localeCompare(b.id));
      const limit = Math.max(1, Math.min(Number(ctx.query.get('limit')) || 50, 100));
      const rows = visible.filter((c) => !cursor || c.id > cursor),
        page = rows.slice(0, limit);
      return {
        contacts: page,
        nextCursor: rows.length > page.length ? page.at(-1)?.id : null,
      };
    });
    // Titles of the company and contact chips a page shows; records the
    // viewer cannot open, or that do not exist, are left out.
    r.post('/crm/previews', async (ctx) => {
      const data = records(ctx.store, ctx.store.session.userId);
      const body =
        (await ctx.json<{ companyIds?: string[]; contactIds?: string[] }>()) ??
        {};
      return {
        companies: (body.companyIds ?? []).flatMap((id) => {
          const company = data?.companies.get(id);
          return company
            ? [
                {
                  id,
                  name: company.name,
                  primaryDomain: company.domains[0]?.domain ?? null,
                  updatedAt: company.updatedAt,
                },
              ]
            : [];
        }),
        contacts: (body.contactIds ?? []).flatMap((id) => {
          const contact = data?.contacts.get(id);
          return contact
            ? [
                {
                  id,
                  name: contact.name,
                  email: contact.email,
                  updatedAt: contact.updatedAt,
                },
              ]
            : [];
        }),
      };
    });
    r.get('/crm/contacts/by-email', (ctx) => {
      const data = records(ctx.store, ctx.store.session.userId);
      if (!data) return status(403);
      const email = ctx.query.get('email')?.trim().toLowerCase();
      return {
        contact: [...data.contacts.values()].find((c) => c.email === email) ?? null,
      };
    });
    r.get(
      '/crm/contacts/:contactId',
      (ctx) =>
        records(ctx.store, ctx.store.session.userId)?.contacts.get(
          ctx.params.contactId
        ) ?? status(404)
    );
    r.get('/crm/contacts/:contactId/phones', (ctx) => {
      const contact = records(ctx.store, ctx.store.session.userId)?.contacts.get(
        ctx.params.contactId
      );
      if (!contact) return status(404);
      return { phones: contactPhones(ctx.store, contact.id, contact) };
    });
    r.put('/crm/contacts/:contactId/phones', async (ctx) => {
      const contact = records(ctx.store, ctx.store.session.userId)?.contacts.get(
        ctx.params.contactId
      );
      if (!contact) return status(404);
      const body = await ctx.json<{ phones?: string[] }>();
      if (!Array.isArray(body?.phones)) return status(400);
      const current = contactPhones(ctx.store, contact.id, contact);
      return {
        phones: saveContactPhones(ctx.store, contact.id, current, body.phones),
      };
    });
  },
  'calendar-contacts-crm'
);

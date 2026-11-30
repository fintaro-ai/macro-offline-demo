import type { CrmCompanyResponse } from '@service-storage/generated/schemas/crmCompanyResponse';
import type { CrmContactDetailResponse } from '@service-storage/generated/schemas/crmContactDetailResponse';
import { DEMO_TEAM, type DemoCompanyRow } from '../../../seed/world';
import { ids } from '../../../store/ids';
import type { DemoStore } from '../../../store/store';
import { memberId, teamMembers } from '../../auth/model';

type Contact = CrmContactDetailResponse & { phone: string };

export function records(store: DemoStore, viewer: string | null) {
  const teamId = ids.uuid('team:' + DEMO_TEAM.key);
  if (
    !store.session.signedIn ||
    !viewer ||
    store.session.userId !== viewer ||
    !teamMembers(store).get(memberId(teamId, viewer))?.crm_access
  )
    return undefined;

  const companies = new Map<string, CrmCompanyResponse>();
  const contacts = new Map<string, Contact>();
  const createdAt = store.world.seededAt;
  for (const row of store.table<DemoCompanyRow>('companies').list()) {
    const domain = {
      id: ids.uuid('crm-domain:' + row.id + ':' + row.domain),
      companyId: row.id,
      domain: row.domain,
      createdAt,
    };
    const company: CrmCompanyResponse = {
      id: row.id,
      teamId,
      name: row.name,
      description: row.industry + ' · ' + row.city,
      domains: [domain],
      hidden: false,
      emailSync: false,
      createdAt,
      updatedAt: createdAt,
      contacts: [],
    };
    companies.set(company.id, company);
    for (const author of row.contacts) {
      const id = ids.uuid('crm-contact:' + row.key + ':' + author.key);
      const person = {
        id,
        name: author.name,
        email: author.email,
        emails: [author.email],
        companyId: row.id,
        companyDomain: true,
        companyDomainEmails: [author.email],
        personalEmail: false,
        hidden: false,
        firstInteraction: createdAt,
        lastInteraction: createdAt,
        createdAt,
        updatedAt: createdAt,
      };
      company.contacts.push(person);
      contacts.set(id, {
        ...person,
        phone: author.phone,
        company: { id: row.id, name: row.name, domain: row.domain, hidden: false },
      });
    }
  }
  return { teamId, companies, contacts };
}

import { beforeAll, expect, it } from 'vitest';
import { executeDemoGraphql } from '../../../graphql/executor';
import { handleDemoRequest } from '../../../runtime/router';
import { seedWorld } from '../../../seed';
import '../../../seed/auth';
import { DEMO_PEOPLE } from '../../../seed/world';
import { setDemoStore } from '../../../store/current';
import { DemoStore } from '../../../store/store';
import './index';
const store = new DemoStore('de');
beforeAll(async () => {
  setDemoStore(store);
  await store.load({ locale: 'de', version: 9011, seed: seedWorld, hooks: [] });
});
const probe = () =>
  executeDemoGraphql({
    query:
      'query($input:SoupInput!){user{soup(input:$input){items{__typename ... on GraphqlSoupCrmCompany{id name domains} ... on GraphqlSoupCrmContact{id name parentCompanyId emailAddress}}}}}',
    variables: {
      input: {
        initial: {
          limit: 100,
          filters: {
            crmCompanyFilter: { literal: { hidden: false } },
            crmContactFilter: { literal: { include: true } },
          },
        },
      },
    },
  });
const get = (path: string) =>
  handleDemoRequest(new Request('https://demo.invalid/dss/crm/' + path));
it('resolves both real CRM lists and opens their linked REST detail records', async () => {
  const res = await probe();
  expect(res.errors).toBeUndefined();
  const { items } = (
    res.data as {
      user: {
        soup: {
          items: {
            id: string;
            name: string;
            parentCompanyId?: string;
            __typename: string;
          }[];
        };
      };
    }
  ).user.soup;
  const companies = items.filter((r) => r.__typename === 'GraphqlSoupCrmCompany'),
    people = items.filter((r) => r.__typename === 'GraphqlSoupCrmContact');
  const company = companies.find((c) => c.name === 'Donautal Logistik AG')!,
    person = people.find((c) => c.name === 'Markus Ebner')!;
  expect(company.id).toBe('cc5edddb-1025-5070-b9aa-cade847e052e');
  expect(person.parentCompanyId).toBe(company.id);
  const detail = await get('companies/' + company.id);
  expect(detail.status).toBe(200);
  expect((await detail.json()).contacts).toEqual(
    expect.arrayContaining([expect.objectContaining({ id: person.id })])
  );
  const profile = await get('contacts/' + person.id);
  expect(profile.status).toBe(200);
  expect(await profile.json()).toMatchObject({
    name: 'Markus Ebner',
    company: { id: company.id, name: company.name },
  });
  const page = await get('companies/' + company.id + '/contacts/page?limit=1');
  const first = await page.json();
  expect(first.contacts).toHaveLength(1);
  expect(first.nextCursor).toBeTruthy();
  console.log('Seeded CRM records', {
    companies: companies.length,
    people: people.length,
    company: company.id,
    person: person.id,
  });
});
it('respects the real team CRM permission for a denied viewer', async () => {
  const owner = store.session;
  try {
    store.setSession({
      signedIn: true,
      userId: DEMO_PEOPLE.find((p) => p.key === 'felix')!.userId,
    });
    expect((await probe()).data).toEqual({ user: { soup: { items: [] } } });
    expect((await get('companies/cc5edddb-1025-5070-b9aa-cade847e052e')).status).toBe(
      404
    );
  } finally {
    store.setSession(owner);
  }
});

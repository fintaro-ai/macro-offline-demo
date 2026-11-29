/**
 * The fictional world every domain seeds from: Alpenblick Software GmbH in
 * Vienna, its people, and the companies it works with. Everything here is
 * invented; domains use the `.example` TLD only. Names are the same in both
 * locales; descriptive text comes as `{ de, en }`.
 */
import { macroUserId } from '../store/ids';
import { initialsAvatar } from './avatars';
import { registerSeed } from './registry';

export type DemoText = { de: string; en: string };

export type DemoGroupKey =
  | 'management'
  | 'sales'
  | 'product'
  | 'success'
  | 'finance'
  | 'marketing'
  | 'people';

export type DemoTeamRole = 'owner' | 'admin' | 'member';

export type DemoSeatPlan = 'premium' | 'business' | 'max';

export type DemoPerson = {
  /** Stable seed key, e.g. `lena`; use it in `ids.uuid('…:lena')`. */
  key: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  name: string;
  role: DemoText;
  location: string;
  groups: readonly DemoGroupKey[];
  phone: string;
  avatarUrl: string;
  teamRole: DemoTeamRole;
  seatPlan: DemoSeatPlan;
  /** Days before the demo date the person joined Alpenblick. */
  joinedDaysAgo: number;
};

export type DemoCompanyStage =
  | 'lead'
  | 'qualified'
  | 'proposal'
  | 'negotiation'
  | 'won'
  | 'customer'
  | 'lost'
  | 'partner'
  | 'service-provider'
  | 'supplier';

export type DemoContact = {
  key: string;
  name: string;
  email: string;
  role: DemoText;
  phone: string;
};

export type DemoCompany = {
  key: string;
  name: string;
  domain: string;
  city: string;
  country: 'AT' | 'DE';
  industry: DemoText;
  stage: DemoCompanyStage;
  status: DemoText;
  /** Expected annual value in euros; `null` for partners and suppliers. */
  pipelineValueEur: number | null;
  contacts: readonly DemoContact[];
};

export type DemoGroup = { key: DemoGroupKey; name: DemoText };

export type DemoTeam = {
  key: string;
  name: string;
  slug: string;
  domain: string;
  city: string;
  description: DemoText;
  /** Monthly price per user in euros; Enterprise is priced on request. */
  plans: readonly { key: string; name: string; priceEur: number | null }[];
  groups: readonly DemoGroup[];
};

export const DEMO_DOMAIN = 'alpenblick.example';

export const DEMO_TEAM: DemoTeam = {
  key: 'alpenblick',
  name: 'Alpenblick Software GmbH',
  // Never the Macro staff slug (`MACRO`), which unlocks internal pages.
  slug: 'ALPENBLICK',
  domain: DEMO_DOMAIN,
  city: 'Wien',
  description: {
    de: 'B2B-SaaS „Alpenblick Cloud“: Einsatzplanung, Wartung und Kundenportal für Mittelstand und Stadtwerke. 38 Mitarbeitende in Wien, München und Berlin.',
    en: 'B2B SaaS “Alpenblick Cloud”: field scheduling, maintenance and a customer portal for mid-sized companies and municipal utilities. 38 people in Vienna, Munich and Berlin.',
  },
  plans: [
    { key: 'starter', name: 'Starter', priceEur: 29 },
    { key: 'business', name: 'Business', priceEur: 79 },
    { key: 'enterprise', name: 'Enterprise', priceEur: null },
  ],
  groups: [
    { key: 'management', name: { de: 'Geschäftsführung', en: 'Management' } },
    { key: 'sales', name: { de: 'Vertrieb', en: 'Sales' } },
    {
      key: 'product',
      name: { de: 'Produkt & Entwicklung', en: 'Product & Engineering' },
    },
    {
      key: 'success',
      name: {
        de: 'Customer Success & Support',
        en: 'Customer Success & Support',
      },
    },
    { key: 'finance', name: { de: 'Finanzen', en: 'Finance' } },
    { key: 'marketing', name: { de: 'Marketing', en: 'Marketing' } },
    { key: 'people', name: { de: 'People', en: 'People' } },
  ],
};

type PersonInput = Omit<
  DemoPerson,
  'userId' | 'email' | 'name' | 'avatarUrl'
> & { localPart: string };

function person(input: PersonInput): DemoPerson {
  const { localPart, ...rest } = input;
  const email = `${localPart}@${DEMO_DOMAIN}`;
  const name = `${input.firstName} ${input.lastName}`;
  return {
    ...rest,
    email,
    name,
    userId: macroUserId(email),
    avatarUrl: initialsAvatar(name),
  };
}

/** The twelve people of Alpenblick. `DEMO_PEOPLE[0]` is the signed-in user. */
export const DEMO_PEOPLE: readonly DemoPerson[] = [
  person({
    key: 'lena',
    localPart: 'lena.hofer',
    firstName: 'Lena',
    lastName: 'Hofer',
    role: { de: 'Geschäftsführerin (CEO)', en: 'Managing Director (CEO)' },
    location: 'Wien',
    groups: ['management'],
    phone: '+43 1 555 0101',
    teamRole: 'owner',
    seatPlan: 'max',
    joinedDaysAgo: 2900,
  }),
  person({
    key: 'max',
    localPart: 'max.gruber',
    firstName: 'Maximilian',
    lastName: 'Gruber',
    role: { de: 'CTO', en: 'CTO' },
    location: 'Wien',
    groups: ['management', 'product'],
    phone: '+43 1 555 0102',
    teamRole: 'admin',
    seatPlan: 'max',
    joinedDaysAgo: 2880,
  }),
  person({
    key: 'sophie',
    localPart: 'sophie.wagner',
    firstName: 'Sophie',
    lastName: 'Wagner',
    role: { de: 'Leitung Vertrieb DACH', en: 'Head of Sales DACH' },
    location: 'München',
    groups: ['sales'],
    phone: '+49 89 555 0103',
    teamRole: 'admin',
    seatPlan: 'business',
    joinedDaysAgo: 1460,
  }),
  person({
    key: 'jonas',
    localPart: 'jonas.berger',
    firstName: 'Jonas',
    lastName: 'Berger',
    role: { de: 'Customer Success', en: 'Customer Success' },
    location: 'Wien',
    groups: ['success'],
    phone: '+43 1 555 0104',
    teamRole: 'member',
    seatPlan: 'business',
    joinedDaysAgo: 1100,
  }),
  person({
    key: 'anna',
    localPart: 'anna.steiner',
    firstName: 'Anna',
    lastName: 'Steiner',
    role: { de: 'Finanzen & Buchhaltung', en: 'Finance & Accounting' },
    location: 'Wien',
    groups: ['finance'],
    phone: '+43 1 555 0105',
    teamRole: 'member',
    seatPlan: 'business',
    joinedDaysAgo: 1700,
  }),
  person({
    key: 'lukas',
    localPart: 'lukas.mayer',
    firstName: 'Lukas',
    lastName: 'Mayer',
    role: { de: 'Produktmanagement', en: 'Product Management' },
    location: 'Berlin',
    groups: ['product'],
    phone: '+49 30 555 0106',
    teamRole: 'member',
    seatPlan: 'business',
    joinedDaysAgo: 900,
  }),
  person({
    key: 'katharina',
    localPart: 'katharina.huber',
    firstName: 'Katharina',
    lastName: 'Huber',
    role: { de: 'Marketing', en: 'Marketing' },
    location: 'Wien',
    groups: ['marketing'],
    phone: '+43 1 555 0107',
    teamRole: 'member',
    seatPlan: 'business',
    joinedDaysAgo: 760,
  }),
  person({
    key: 'david',
    localPart: 'david.novak',
    firstName: 'David',
    lastName: 'Novak',
    role: { de: 'Senior Developer', en: 'Senior Developer' },
    location: 'Brno (remote)',
    groups: ['product'],
    phone: '+420 5 555 0108',
    teamRole: 'member',
    seatPlan: 'max',
    joinedDaysAgo: 1300,
  }),
  person({
    key: 'elif',
    localPart: 'elif.yilmaz',
    firstName: 'Elif',
    lastName: 'Yılmaz',
    role: { de: 'UX-Design', en: 'UX Design' },
    location: 'Berlin',
    groups: ['product'],
    phone: '+49 30 555 0109',
    teamRole: 'member',
    seatPlan: 'business',
    joinedDaysAgo: 640,
  }),
  person({
    key: 'tobias',
    localPart: 'tobias.schmid',
    firstName: 'Tobias',
    lastName: 'Schmid',
    role: { de: 'Support-Lead', en: 'Support Lead' },
    location: 'Graz',
    groups: ['success'],
    phone: '+43 316 555 0110',
    teamRole: 'member',
    seatPlan: 'business',
    joinedDaysAgo: 1000,
  }),
  person({
    key: 'miriam',
    localPart: 'miriam.kovac',
    firstName: 'Miriam',
    lastName: 'Kovač',
    role: { de: 'People & Recruiting', en: 'People & Recruiting' },
    location: 'Wien',
    groups: ['people'],
    phone: '+43 1 555 0111',
    teamRole: 'admin',
    seatPlan: 'business',
    joinedDaysAgo: 820,
  }),
  person({
    key: 'felix',
    localPart: 'felix.brandstaetter',
    firstName: 'Felix',
    lastName: 'Brandstätter',
    role: { de: 'Werkstudent Data', en: 'Working Student, Data' },
    location: 'Linz',
    groups: ['product'],
    phone: '+43 732 555 0112',
    teamRole: 'member',
    seatPlan: 'premium',
    joinedDaysAgo: 150,
  }),
];

/** The signed-in demo user. */
export const DEMO_VIEWER: DemoPerson = DEMO_PEOPLE[0]!;

/**
 * A new hire who is invited to Alpenblick but has not onboarded yet:
 * `?demo-start=onboarding` signs her in, and the real onboarding runs.
 */
export const DEMO_NEW_HIRE: DemoPerson = person({
  key: 'clara',
  localPart: 'clara.neumann',
  firstName: 'Clara',
  lastName: 'Neumann',
  role: { de: 'Vertrieb (neu im Team)', en: 'Sales (new to the team)' },
  location: 'Wien',
  groups: ['sales'],
  phone: '+43 1 555 0113',
  teamRole: 'member',
  seatPlan: 'business',
  joinedDaysAgo: 0,
});

export function findDemoPerson(userIdOrEmail: string): DemoPerson | undefined {
  const needle = userIdOrEmail.toLowerCase();
  return [...DEMO_PEOPLE, DEMO_NEW_HIRE].find(
    (candidate) => candidate.userId === needle || candidate.email === needle
  );
}

type CompanyInput = Omit<DemoCompany, 'contacts'> & {
  contacts: readonly Omit<DemoContact, 'email'>[];
};

function contactEmail(name: string, domain: string): string {
  const plain = name
    .replace(/^(Dr\.|Mag\.)\s+/u, '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/ß/gu, 'ss')
    .toLowerCase()
    .split(/\s+/u);
  return `${plain[0]}.${plain[plain.length - 1]}@${domain}`;
}

function company(input: CompanyInput): DemoCompany {
  return {
    ...input,
    contacts: input.contacts.map((contact) => ({
      ...contact,
      email: contactEmail(contact.name, input.domain),
    })),
  };
}

/** Customers, prospects and partners (the CRM, mail and calendar draw on them). */
export const DEMO_COMPANIES: readonly DemoCompany[] = [
  company({
    key: 'donautal',
    name: 'Donautal Logistik AG',
    domain: 'donautal-logistik.example',
    city: 'Regensburg',
    country: 'DE',
    industry: { de: 'Logistik', en: 'Logistics' },
    stage: 'proposal',
    status: {
      de: 'Angebot (Flottenmodul, 120 Lizenzen)',
      en: 'Proposal (fleet module, 120 licenses)',
    },
    pipelineValueEur: 113_760,
    contacts: [
      {
        key: 'ebner',
        name: 'Markus Ebner',
        role: { de: 'Leiter Fuhrpark', en: 'Head of Fleet' },
        phone: '+49 941 555 2101',
      },
      {
        key: 'reiter',
        name: 'Claudia Reiter',
        role: { de: 'Einkauf', en: 'Procurement' },
        phone: '+49 941 555 2102',
      },
      {
        key: 'lindner',
        name: 'Stefan Lindner',
        role: { de: 'IT-Leiter', en: 'Head of IT' },
        phone: '+49 941 555 2103',
      },
    ],
  }),
  company({
    key: 'feldkirch',
    name: 'Stadtwerke Feldkirch',
    domain: 'stadtwerke-feldkirch.example',
    city: 'Feldkirch',
    country: 'AT',
    industry: { de: 'Energie/Versorger', en: 'Energy & utilities' },
    stage: 'negotiation',
    status: {
      de: 'Verhandlung (Ausschreibung)',
      en: 'Negotiation (public tender)',
    },
    pipelineValueEur: 84_000,
    contacts: [
      {
        key: 'fink',
        name: 'Martin Fink',
        role: { de: 'Bereichsleiter Netze', en: 'Head of Grid Operations' },
        phone: '+43 5522 555 310',
      },
      {
        key: 'moosbrugger',
        name: 'Sabine Moosbrugger',
        role: { de: 'Vergabestelle', en: 'Tender Office' },
        phone: '+43 5522 555 311',
      },
    ],
  }),
  company({
    key: 'kaltenbach',
    name: 'Brauerei Kaltenbach KG',
    domain: 'brauerei-kaltenbach.example',
    city: 'Salzburg',
    country: 'AT',
    industry: { de: 'Lebensmittel', en: 'Food & beverage' },
    stage: 'won',
    status: {
      de: 'Gewonnen (Business, 45 Nutzer)',
      en: 'Won (Business, 45 users)',
    },
    pipelineValueEur: 42_660,
    contacts: [
      {
        key: 'kaltenbach',
        name: 'Georg Kaltenbach',
        role: { de: 'Geschäftsführer', en: 'Managing Director' },
        phone: '+43 662 555 4120',
      },
      {
        key: 'aigner',
        name: 'Theresa Aigner',
        role: { de: 'Buchhaltung', en: 'Accounting' },
        phone: '+43 662 555 4121',
      },
    ],
  }),
  company({
    key: 'hofmann',
    name: 'Hofmann Maschinenbau GmbH',
    domain: 'hofmann-maschinenbau.example',
    city: 'Stuttgart',
    country: 'DE',
    industry: { de: 'Maschinenbau', en: 'Mechanical engineering' },
    stage: 'qualified',
    status: {
      de: 'Qualifiziert (Wartungsportal)',
      en: 'Qualified (maintenance portal)',
    },
    pipelineValueEur: 66_000,
    contacts: [
      {
        key: 'hofmann',
        name: 'Ralf Hofmann',
        role: { de: 'Leiter Service', en: 'Head of Service' },
        phone: '+49 711 555 3300',
      },
      {
        key: 'schreiber',
        name: 'Julia Schreiber',
        role: { de: 'Projektleiterin', en: 'Project Manager' },
        phone: '+49 711 555 3301',
      },
    ],
  }),
  company({
    key: 'steinbauer',
    name: 'Bäckerei Steinbauer GmbH',
    domain: 'baeckerei-steinbauer.example',
    city: 'Linz',
    country: 'AT',
    industry: { de: 'Handwerk/Filialen', en: 'Bakery chain' },
    stage: 'customer',
    status: {
      de: 'Bestandskunde (Starter → Business)',
      en: 'Existing customer (Starter → Business)',
    },
    pipelineValueEur: 9_480,
    contacts: [
      {
        key: 'steinbauer',
        name: 'Monika Steinbauer',
        role: { de: 'Inhaberin', en: 'Owner' },
        phone: '+43 732 555 7711',
      },
    ],
  }),
  company({
    key: 'nordlicht',
    name: 'Nordlicht Energie GmbH',
    domain: 'nordlicht-energie.example',
    city: 'Hamburg',
    country: 'DE',
    industry: { de: 'Erneuerbare Energien', en: 'Renewable energy' },
    stage: 'lead',
    status: { de: 'Lead (Messe-Kontakt)', en: 'Lead (trade fair contact)' },
    pipelineValueEur: 30_000,
    contacts: [
      {
        key: 'petersen',
        name: 'Jan Petersen',
        role: { de: 'Leiter Betrieb', en: 'Head of Operations' },
        phone: '+49 40 555 6200',
      },
      {
        key: 'carstens',
        name: 'Insa Carstens',
        role: {
          de: 'Assistenz der Geschäftsführung',
          en: 'Executive Assistant',
        },
        phone: '+49 40 555 6201',
      },
    ],
  }),
  company({
    key: 'zirbenholz',
    name: 'Zirbenholz Möbelmanufaktur',
    domain: 'zirbenholz.example',
    city: 'Schwaz',
    country: 'AT',
    industry: { de: 'Handwerk', en: 'Craft manufacturing' },
    stage: 'lost',
    status: { de: 'Verloren (Budget 2027)', en: 'Lost (budget moved to 2027)' },
    pipelineValueEur: 7_200,
    contacts: [
      {
        key: 'zangerl',
        name: 'Florian Zangerl',
        role: { de: 'Geschäftsführer', en: 'Managing Director' },
        phone: '+43 5242 555 180',
      },
    ],
  }),
  company({
    key: 'weber',
    name: 'Praxisgemeinschaft Dr. Weber',
    domain: 'praxis-weber.example',
    city: 'Graz',
    country: 'AT',
    industry: { de: 'Gesundheit', en: 'Healthcare' },
    stage: 'lead',
    status: { de: 'Lead (DSGVO-Fragen)', en: 'Lead (GDPR questions)' },
    pipelineValueEur: 5_400,
    contacts: [
      {
        key: 'weber',
        name: 'Dr. Helga Weber',
        role: { de: 'Praxisinhaberin', en: 'Practice Owner' },
        phone: '+43 316 555 9020',
      },
      {
        key: 'leitner',
        name: 'Petra Leitner',
        role: { de: 'Praxismanagerin', en: 'Practice Manager' },
        phone: '+43 316 555 9021',
      },
    ],
  }),
  company({
    key: 'bergwerk',
    name: 'Bergwerk Outdoor GmbH',
    domain: 'bergwerk-outdoor.example',
    city: 'Innsbruck',
    country: 'AT',
    industry: { de: 'Einzelhandel', en: 'Retail' },
    stage: 'qualified',
    status: { de: 'Qualifiziert', en: 'Qualified' },
    pipelineValueEur: 18_960,
    contacts: [
      {
        key: 'rainer',
        name: 'Lisa Rainer',
        role: { de: 'Leiterin Filialen', en: 'Head of Stores' },
        phone: '+43 512 555 4401',
      },
      {
        key: 'praxmarer',
        name: 'Thomas Praxmarer',
        role: { de: 'IT', en: 'IT' },
        phone: '+43 512 555 4402',
      },
    ],
  }),
  company({
    key: 'pichler',
    name: 'Kanzlei Pichler & Partner',
    domain: 'pichler-partner.example',
    city: 'Wien',
    country: 'AT',
    industry: { de: 'Recht', en: 'Legal' },
    stage: 'partner',
    status: { de: 'Partner (AVV-Prüfung)', en: 'Partner (DPA review)' },
    pipelineValueEur: null,
    contacts: [
      {
        key: 'pichler',
        name: 'Mag. Bernhard Pichler',
        role: { de: 'Rechtsanwalt, Partner', en: 'Attorney, Partner' },
        phone: '+43 1 555 2210',
      },
      {
        key: 'hartl',
        name: 'Dr. Eva Hartl',
        role: {
          de: 'Rechtsanwältin (Datenschutz)',
          en: 'Attorney (Data Protection)',
        },
        phone: '+43 1 555 2211',
      },
    ],
  }),
  company({
    key: 'moser',
    name: 'Moser Steuerberatung',
    domain: 'moser-steuerberatung.example',
    city: 'Wien',
    country: 'AT',
    industry: { de: 'Steuerberatung', en: 'Tax advisory' },
    stage: 'service-provider',
    status: { de: 'Dienstleister', en: 'Service provider' },
    pipelineValueEur: null,
    contacts: [
      {
        key: 'moser',
        name: 'Christine Moser',
        role: { de: 'Steuerberaterin', en: 'Tax Advisor' },
        phone: '+43 1 555 8830',
      },
    ],
  }),
  company({
    key: 'rzsued',
    name: 'Rechenzentrum Süd GmbH',
    domain: 'rechenzentrum-sued.example',
    city: 'Nürnberg',
    country: 'DE',
    industry: {
      de: 'Hosting (DE-Rechenzentrum)',
      en: 'Hosting (German data center)',
    },
    stage: 'supplier',
    status: { de: 'Lieferant', en: 'Supplier' },
    pipelineValueEur: null,
    contacts: [
      {
        key: 'wolf',
        name: 'Andreas Wolf',
        role: { de: 'Account Manager', en: 'Account Manager' },
        phone: '+49 911 555 5050',
      },
      {
        key: 'bauer',
        name: 'Kerstin Bauer',
        role: { de: 'Technischer Support', en: 'Technical Support' },
        phone: '+49 911 555 5051',
      },
    ],
  }),
];

/** Rows of the `people` table: one per Alpenblick person and the new hire. */
export type DemoPersonRow = DemoPerson & { id: string; joinedAt: string };

/** Rows of the `companies` table. */
export type DemoCompanyRow = Omit<DemoCompany, 'industry' | 'status'> & {
  id: string;
  industry: string;
  status: string;
};

registerSeed(
  'world',
  (world, ctx) => {
    const people: Record<string, DemoPersonRow> = {};
    for (const member of [...DEMO_PEOPLE, DEMO_NEW_HIRE]) {
      people[member.userId] = {
        ...member,
        id: member.userId,
        joinedAt: ctx.at({ days: -member.joinedDaysAgo }),
      };
    }
    world.tables.people = people;

    const companies: Record<string, DemoCompanyRow> = {};
    for (const entry of DEMO_COMPANIES) {
      const id = ctx.ids.uuid(`company:${entry.key}`);
      companies[id] = {
        ...entry,
        id,
        industry: ctx.text(entry.industry),
        status: ctx.text(entry.status),
      };
    }
    world.tables.companies = companies;

    world.kv['world:team'] = {
      id: ctx.ids.uuid(`team:${DEMO_TEAM.key}`),
      name: DEMO_TEAM.name,
      description: ctx.text(DEMO_TEAM.description),
    };
  },
  { order: 0 }
);

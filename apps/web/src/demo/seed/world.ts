/**
 * The fictional world every domain seeds from: a team, its people, and the
 * companies it works with. Everything here is invented; domains use the
 * `.example` TLD only. Names are the same in both locales; descriptive text
 * comes as `{ de, en }`.
 *
 * The team and its people belong to a world pack (`world/`): Alpenblick
 * Software GmbH in Vienna for Original Macro and every kit without a cast of
 * its own, the Kira brand's team for the Kira kits. `activateWorldPack` picks
 * one once per boot, before any world loads; the exports below are live
 * bindings, so importers see the active cast. Read them inside functions,
 * never while a module is evaluated.
 */
import { registerSeed } from './registry';
import { ALPENBLICK_PACK } from './world/alpenblick';
import { KIRA_PACK } from './world/kira';
import type {
  DemoCompany,
  DemoContact,
  DemoPerson,
  DemoTeam,
  DemoWorldPack,
} from './world/types';

export type {
  DemoCompany,
  DemoCompanyStage,
  DemoContact,
  DemoGroup,
  DemoGroupKey,
  DemoPerson,
  DemoSeatPlan,
  DemoTeam,
  DemoTeamRole,
  DemoText,
  DemoWorldPack,
} from './world/types';

/** Every pack, the default first. */
export const DEMO_WORLD_PACKS: readonly DemoWorldPack[] = [
  ALPENBLICK_PACK,
  KIRA_PACK,
];

/** The pack a boot without a brand of its own (and Original Macro) shows. */
export const DEFAULT_WORLD_PACK_ID = ALPENBLICK_PACK.id;

/** The pack of a Branding Studio kit: its own, else the default. */
export function worldPackForKit(kitId: string | undefined): DemoWorldPack {
  return (
    DEMO_WORLD_PACKS.find((pack) => kitId && pack.kitIds.includes(kitId)) ??
    ALPENBLICK_PACK
  );
}

export let DEMO_PACK: DemoWorldPack = ALPENBLICK_PACK;
export let DEMO_DOMAIN: string = ALPENBLICK_PACK.domain;
export let DEMO_TEAM: DemoTeam = ALPENBLICK_PACK.team;
/** The active cast. `DEMO_PEOPLE[0]` is the signed-in user. */
export let DEMO_PEOPLE: readonly DemoPerson[] = ALPENBLICK_PACK.people;
/** The signed-in demo user. */
export let DEMO_VIEWER: DemoPerson = ALPENBLICK_PACK.people[0]!;
/**
 * A new hire who is invited to the team but has not onboarded yet:
 * `?demo-start=onboarding` signs them in, and the real onboarding runs.
 */
export let DEMO_NEW_HIRE: DemoPerson = ALPENBLICK_PACK.newHire;

/**
 * Makes the pack of `kitId` the active cast. Called once per boot, right
 * after the brand is known and before the store loads; seeds and handlers
 * read the cast afterwards. Returns the pack.
 */
export function activateWorldPack(kitId: string | undefined): DemoWorldPack {
  return activatePack(worldPackForKit(kitId));
}

/** Activates a pack by its id (tests, tools); an unknown id keeps the default. */
export function activateWorldPackById(id: string): DemoWorldPack {
  return activatePack(
    DEMO_WORLD_PACKS.find((pack) => pack.id === id) ?? ALPENBLICK_PACK
  );
}

function activatePack(pack: DemoWorldPack): DemoWorldPack {
  DEMO_PACK = pack;
  DEMO_DOMAIN = pack.domain;
  DEMO_TEAM = pack.team;
  DEMO_PEOPLE = pack.people;
  DEMO_VIEWER = pack.people[0]!;
  DEMO_NEW_HIRE = pack.newHire;
  return pack;
}

/** The person a seed means by `key`; a key without a person of its own resolves to its stand-in. */
export function demoPerson(key: string): DemoPerson | undefined {
  const resolved = DEMO_PACK.aliases[key] ?? key;
  return DEMO_PEOPLE.find((person) => person.key === resolved);
}

/** The team's name and, when it has one, its town: the line under an imported signature. */
export function demoTeamLine(): string {
  return DEMO_TEAM.city
    ? `${DEMO_TEAM.name} · ${DEMO_TEAM.city}`
    : DEMO_TEAM.name;
}

/** The person for `key`, else the signed-in user: for seeds that must name someone. */
export function demoPersonOrViewer(key: string): DemoPerson {
  return demoPerson(key) ?? DEMO_VIEWER;
}

export function findDemoPerson(userIdOrEmail: string): DemoPerson | undefined {
  const needle = userIdOrEmail.toLowerCase();
  return [...DEMO_PEOPLE, DEMO_NEW_HIRE].find(
    (candidate) => candidate.userId === needle || candidate.email === needle
  );
}

/** Whether the person may use the CRM (the setting's one example has none). */
export function demoPersonHasCrmAccess(person: DemoPerson): boolean {
  return !DEMO_PACK.noCrmAccess.includes(person.key);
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

/** Rows of the `people` table: one per person of the active cast and the new hire. */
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

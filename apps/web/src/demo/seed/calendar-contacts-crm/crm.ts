/**
 * The CRM of Alpenblick: the twelve companies of `seed/world.ts` with their
 * contacts, fourteen more trade-fair leads and prospects from Austria and
 * Germany (two archived), owners, deal values in euros, blocked domains and
 * the email-privacy choices of the team.
 */
import type { DemoWorld } from '../../store/types';
import type { DemoSeedContext } from '../registry';
import { DEMO_PACK, type DemoCompanyStage, type DemoText } from '../world';
import {
  CRM_KV,
  CRM_TABLES,
  type CrmBlockedDomainRow,
  type CrmCompanyRow,
  type CrmContactRow,
  type CrmPrivacy,
  type CrmSettings,
  type CrmStageKey,
} from '../../handlers/calendar-contacts-crm/crm/model';

type ExtraContact = { key: string; name: string; role: DemoText; phone: string };

type ExtraCompany = {
  key: string;
  name: string;
  domain: string;
  city: string;
  country: 'AT' | 'DE';
  industry: DemoText;
  stage: CrmStageKey;
  value: number | null;
  owner: string;
  hidden?: boolean;
  contacts: ExtraContact[];
  description: DemoText;
};

const DESCRIPTIONS: Record<string, DemoText> = {
  donautal: {
    de: 'Spedition mit 14 Standorten entlang der Donau, 380 Lkw. Sucht ein Flottenmodul für Disposition, Werkstattaufträge und Fahrer-App. Angebot NL-2026-114 über 120 Lizenzen liegt beim Einkauf.',
    en: 'Haulier with 14 sites along the Danube and 380 trucks. Needs a fleet module for dispatch, workshop orders and a driver app. Proposal NL-2026-114 for 120 licenses is with procurement.',
  },
  feldkirch: {
    de: 'Kommunaler Versorger (Strom, Wasser, Glasfaser) mit 120 Mitarbeitenden im Netzbetrieb. Öffentliche Ausschreibung „Digitale Einsatzplanung Netze“, Zuschlag bis Ende Jänner.',
    en: 'Municipal utility (power, water, fibre) with 120 people in grid operations. Public tender “Digital field scheduling for grid operations”, award by the end of January.',
  },
  kaltenbach: {
    de: 'Familienbrauerei in Salzburg, seit Oktober Kunde im Business-Plan mit 45 Nutzerinnen und Nutzern. Rollout in Abfüllung, Logistik und Gastronomie-Service.',
    en: 'Family brewery in Salzburg, a Business-plan customer with 45 users since October. Rollout in bottling, logistics and the hospitality service team.',
  },
  hofmann: {
    de: 'Sondermaschinenbau, 650 Mitarbeitende. Möchte ein Wartungsportal für Endkunden mit Ersatzteilbestellung und Serviceverträgen. Pilot mit dem Kundendienst geplant.',
    en: 'Special machinery manufacturer with 650 employees. Wants a maintenance portal for end customers with spare-part ordering and service contracts. Pilot with customer service planned.',
  },
  steinbauer: {
    de: 'Bäckerei mit 11 Filialen im Großraum Linz. Seit 2024 Starter-Kunde, Upgrade auf Business für Schichtplanung der Filialen angefragt.',
    en: 'Bakery with 11 stores around Linz. Starter customer since 2024, asked to upgrade to Business for store shift planning.',
  },
  nordlicht: {
    de: 'Betreiber von Wind- und Solarparks in Norddeutschland, 60 Servicetechniker. Kontakt von der Messe, Erstgespräch über den Buchungslink vereinbart.',
    en: 'Operator of wind and solar parks in northern Germany with 60 service technicians. Trade fair contact, intro call booked through the booking link.',
  },
  zirbenholz: {
    de: 'Möbelmanufaktur in Tirol. Projekt auf 2027 verschoben, Budget wurde für eine neue CNC-Anlage verwendet. Wiedervorlage im Frühjahr.',
    en: 'Furniture workshop in Tyrol. Project moved to 2027, the budget went to a new CNC machine. Follow up in spring.',
  },
  weber: {
    de: 'Allgemeinmedizinische Praxisgemeinschaft mit 3 Ärztinnen. Fragen zu DSGVO, Auftragsverarbeitung und Hosting in Österreich vor einer Entscheidung.',
    en: 'General practice with three doctors. Questions on GDPR, data processing and hosting in Austria before deciding.',
  },
  bergwerk: {
    de: 'Outdoor-Fachhändler mit 9 Filialen in Tirol und Vorarlberg. Interesse an Filial-Einsatzplanung und Reparaturannahme über das Kundenportal.',
    en: 'Outdoor retailer with 9 stores in Tyrol and Vorarlberg. Interested in store scheduling and repair intake through the customer portal.',
  },
  pichler: {
    de: 'Wirtschaftskanzlei, berät Alpenblick bei Verträgen, AVV und NIS2. Empfiehlt Alpenblick an Mandanten aus dem Mittelstand.',
    en: 'Business law firm advising Alpenblick on contracts, DPAs and NIS2. Refers mid-sized clients to Alpenblick.',
  },
  moser: {
    de: 'Steuerberatung von Alpenblick: Buchhaltung, Lohnverrechnung und Jahresabschluss.',
    en: "Alpenblick's tax advisor: bookkeeping, payroll and annual accounts.",
  },
  rzsued: {
    de: 'Hosting-Partner mit ISO-27001-zertifiziertem Rechenzentrum in Nürnberg. Betreibt die Produktivumgebung von Alpenblick Cloud.',
    en: 'Hosting partner with an ISO 27001 certified data centre in Nuremberg. Runs the Alpenblick Cloud production environment.',
  },
};

/** world.ts stages → the team's deal stages. */
const STAGE_OF: Record<DemoCompanyStage, CrmStageKey> = {
  lead: 'lead',
  qualified: 'qualified',
  proposal: 'proposal',
  negotiation: 'negotiation',
  won: 'won',
  customer: 'customer',
  lost: 'lost',
  partner: 'partner',
  'service-provider': 'partner',
  supplier: 'partner',
};

const OWNER_OF: Record<string, string> = {
  donautal: 'sophie',
  feldkirch: 'lena',
  kaltenbach: 'jonas',
  hofmann: 'sophie',
  steinbauer: 'jonas',
  nordlicht: 'sophie',
  zirbenholz: 'sophie',
  weber: 'jonas',
  bergwerk: 'sophie',
  pichler: 'lena',
  moser: 'anna',
  rzsued: 'max',
};

const EXTRA_COMPANIES: ExtraCompany[] = [
  {
    key: 'auer-gebaeudetechnik',
    name: 'Gebäudetechnik Auer GmbH',
    domain: 'auer-gebaeudetechnik.example',
    city: 'Wels',
    country: 'AT',
    industry: { de: 'Haustechnik', en: 'Building services' },
    stage: 'lead',
    value: 21_600,
    owner: 'sophie',
    description: {
      de: 'Installateur mit 40 Monteuren, sucht Einsatzplanung mit mobiler Zeiterfassung. Messe-Lead.',
      en: 'Installer with 40 fitters, looking for scheduling with mobile time tracking. Trade fair lead.',
    },
    contacts: [
      { key: 'auer', name: 'Wolfgang Auer', role: { de: 'Geschäftsführer', en: 'Managing Director' }, phone: '+43 7242 555 310' },
      { key: 'gruber', name: 'Sandra Gruber', role: { de: 'Büroleitung', en: 'Office Manager' }, phone: '+43 7242 555 311' },
    ],
  },
  {
    key: 'murtal-elektro',
    name: 'Murtal Elektro Service GmbH',
    domain: 'murtal-elektro.example',
    city: 'Leoben',
    country: 'AT',
    industry: { de: 'Elektrotechnik', en: 'Electrical services' },
    stage: 'qualified',
    value: 28_440,
    owner: 'sophie',
    description: {
      de: 'Elektro- und Blitzschutzbetrieb, 55 Techniker in der Steiermark. Bedarf: Wartungsverträge und Prüfprotokolle digital.',
      en: 'Electrical and lightning-protection contractor with 55 technicians in Styria. Needs digital maintenance contracts and inspection reports.',
    },
    contacts: [
      { key: 'reinisch', name: 'Herbert Reinisch', role: { de: 'Technischer Leiter', en: 'Technical Director' }, phone: '+43 3842 555 120' },
      { key: 'koller', name: 'Verena Koller', role: { de: 'Disposition', en: 'Dispatch' }, phone: '+43 3842 555 121' },
    ],
  },
  {
    key: 'innviertel-landmaschinen',
    name: 'Innviertler Landmaschinen KG',
    domain: 'innviertler-landmaschinen.example',
    city: 'Ried im Innkreis',
    country: 'AT',
    industry: { de: 'Landtechnik', en: 'Agricultural machinery' },
    stage: 'lead',
    value: 12_960,
    owner: 'jonas',
    description: {
      de: 'Händler und Werkstatt für Landmaschinen. Saisonale Spitzen im Service, interessiert an Terminbuchung für Kunden.',
      en: 'Dealer and workshop for agricultural machinery. Seasonal service peaks, interested in customer appointment booking.',
    },
    contacts: [
      { key: 'hofer', name: 'Johann Hofer', role: { de: 'Inhaber', en: 'Owner' }, phone: '+43 7752 555 410' },
    ],
  },
  {
    key: 'seenland-wasser',
    name: 'Seenland Wasserversorgung GmbH',
    domain: 'seenland-wasser.example',
    city: 'Klagenfurt',
    country: 'AT',
    industry: { de: 'Wasserversorgung', en: 'Water supply' },
    stage: 'qualified',
    value: 48_000,
    owner: 'lena',
    description: {
      de: 'Regionaler Wasserversorger, 2.300 km Leitungsnetz. Ausschreibung für Instandhaltungsplanung im Frühjahr erwartet.',
      en: 'Regional water utility with a 2,300 km network. Tender for maintenance planning expected in spring.',
    },
    contacts: [
      { key: 'pirker', name: 'DI Markus Pirker', role: { de: 'Leiter Netzbetrieb', en: 'Head of Network Operations' }, phone: '+43 463 555 220' },
      { key: 'wernig', name: 'Silvia Wernig', role: { de: 'Einkauf', en: 'Procurement' }, phone: '+43 463 555 221' },
    ],
  },
  {
    key: 'brandl-kuehltechnik',
    name: 'Kühltechnik Brandl GmbH',
    domain: 'brandl-kuehltechnik.example',
    city: 'Graz',
    country: 'AT',
    industry: { de: 'Kälte- und Klimatechnik', en: 'Refrigeration & HVAC' },
    stage: 'proposal',
    value: 34_560,
    owner: 'sophie',
    description: {
      de: 'Kälteanlagenbau für Lebensmittelhandel und Gastronomie, 24/7-Notdienst. Angebot für 48 Lizenzen versendet.',
      en: 'Refrigeration systems for grocery and hospitality, 24/7 emergency service. Proposal for 48 licenses sent.',
    },
    contacts: [
      { key: 'brandl', name: 'Andrea Brandl', role: { de: 'Geschäftsführerin', en: 'Managing Director' }, phone: '+43 316 555 330' },
      { key: 'fuchs', name: 'Patrick Fuchs', role: { de: 'Leiter Kundendienst', en: 'Head of Service' }, phone: '+43 316 555 331' },
      { key: 'lang', name: 'Eva Lang', role: { de: 'Controlling', en: 'Controlling' }, phone: '+43 316 555 332' },
    ],
  },
  {
    key: 'pfeiffer-aufzug',
    name: 'Pfeiffer Aufzugsservice GmbH',
    domain: 'pfeiffer-aufzugsservice.example',
    city: 'München',
    country: 'DE',
    industry: { de: 'Aufzugstechnik', en: 'Lift services' },
    stage: 'negotiation',
    value: 57_600,
    owner: 'sophie',
    description: {
      de: 'Wartung von 3.100 Aufzügen in Bayern. Verhandlung über Rahmenvertrag mit Option auf Baden-Württemberg.',
      en: 'Maintains 3,100 lifts in Bavaria. Negotiating a framework agreement with an option for Baden-Württemberg.',
    },
    contacts: [
      { key: 'pfeiffer', name: 'Thomas Pfeiffer', role: { de: 'Geschäftsführer', en: 'Managing Director' }, phone: '+49 89 555 4710' },
      { key: 'kraus', name: 'Natalie Kraus', role: { de: 'Leiterin Service-Innendienst', en: 'Head of Service Desk' }, phone: '+49 89 555 4711' },
    ],
  },
  {
    key: 'hansa-facility',
    name: 'Hansa Facility Services GmbH',
    domain: 'hansa-facility.example',
    city: 'Hamburg',
    country: 'DE',
    industry: { de: 'Facility Management', en: 'Facility management' },
    stage: 'qualified',
    value: 72_000,
    owner: 'sophie',
    description: {
      de: 'Gebäudemanagement für 400 Objekte in Norddeutschland. Ablöse einer Eigenentwicklung geplant.',
      en: 'Facility management for 400 properties in northern Germany. Plans to replace an in-house tool.',
    },
    contacts: [
      { key: 'jensen', name: 'Hauke Jensen', role: { de: 'Bereichsleiter Technik', en: 'Head of Technical Services' }, phone: '+49 40 555 7120' },
      { key: 'meier', name: 'Lea Meier', role: { de: 'Projektleiterin Digitalisierung', en: 'Digitalisation Project Lead' }, phone: '+49 40 555 7121' },
    ],
  },
  {
    key: 'schwaben-solar',
    name: 'Schwaben Solartechnik GmbH',
    domain: 'schwaben-solartechnik.example',
    city: 'Stuttgart',
    country: 'DE',
    industry: { de: 'Photovoltaik', en: 'Solar' },
    stage: 'lead',
    value: 18_000,
    owner: 'sophie',
    description: {
      de: 'Planung und Montage von PV-Anlagen, 30 Monteure. Anfrage über das Website-Formular.',
      en: 'Designs and installs PV systems, 30 fitters. Enquiry through the website form.',
    },
    contacts: [
      { key: 'eberle', name: 'Simon Eberle', role: { de: 'Geschäftsführer', en: 'Managing Director' }, phone: '+49 711 555 2290' },
    ],
  },
  {
    key: 'isartal-medizintechnik',
    name: 'Isartal Medizintechnik Service GmbH',
    domain: 'isartal-medtech.example',
    city: 'München',
    country: 'DE',
    industry: { de: 'Medizintechnik', en: 'Medical technology' },
    stage: 'proposal',
    value: 39_600,
    owner: 'sophie',
    description: {
      de: 'Technischer Service für Kliniken und Praxen, MPG-konforme Prüfnachweise erforderlich. Angebot inklusive Validierungspaket.',
      en: 'Technical service for hospitals and practices, needs compliant inspection records. Proposal includes a validation package.',
    },
    contacts: [
      { key: 'brunner', name: 'Dr. Katrin Brunner', role: { de: 'Qualitätsmanagement', en: 'Quality Management' }, phone: '+49 89 555 6640' },
      { key: 'wimmer', name: 'Florian Wimmer', role: { de: 'Serviceleiter', en: 'Service Manager' }, phone: '+49 89 555 6641' },
    ],
  },
  {
    key: 'rheintal-haustechnik',
    name: 'Rheintal Heizung & Sanitär GmbH',
    domain: 'rheintal-haustechnik.example',
    city: 'Dornbirn',
    country: 'AT',
    industry: { de: 'Haustechnik', en: 'Plumbing & heating' },
    stage: 'customer',
    value: 15_168,
    owner: 'jonas',
    description: {
      de: 'Kunde seit 2023 (Business, 16 Nutzer). Sehr zufrieden, Referenzkunde für Vorarlberg.',
      en: 'Customer since 2023 (Business, 16 users). Very happy, reference customer for Vorarlberg.',
    },
    contacts: [
      { key: 'fend', name: 'Martina Fend', role: { de: 'Geschäftsführerin', en: 'Managing Director' }, phone: '+43 5572 555 180' },
      { key: 'bitschnau', name: 'Lukas Bitschnau', role: { de: 'Monteur, Key User', en: 'Fitter, key user' }, phone: '+43 5572 555 181' },
    ],
  },
  {
    key: 'alpenrhein-seilbahn',
    name: 'Alpenrhein Seilbahntechnik GmbH',
    domain: 'alpenrhein-seilbahn.example',
    city: 'Bludenz',
    country: 'AT',
    industry: { de: 'Seilbahntechnik', en: 'Ropeway engineering' },
    stage: 'qualified',
    value: 31_200,
    owner: 'lena',
    description: {
      de: 'Revision und Wartung von Seilbahnen in Westösterreich. Saisonvorbereitung als Treiber für die Einführung.',
      en: 'Inspects and maintains ropeways in western Austria. Season preparation drives the rollout.',
    },
    contacts: [
      { key: 'netzer', name: 'Christoph Netzer', role: { de: 'Betriebsleiter', en: 'Operations Manager' }, phone: '+43 5552 555 260' },
    ],
  },
  {
    key: 'elbe-kaelte',
    name: 'Elbe Kältetechnik GmbH',
    domain: 'elbe-kaeltetechnik.example',
    city: 'Hamburg',
    country: 'DE',
    industry: { de: 'Kältetechnik', en: 'Refrigeration' },
    stage: 'lost',
    value: 26_400,
    owner: 'sophie',
    description: {
      de: 'Hat sich für eine Branchenlösung mit Warenwirtschaft entschieden. Kontakt halten, Vertrag läuft 3 Jahre.',
      en: 'Chose an industry solution with ERP. Keep in touch, their contract runs three years.',
    },
    contacts: [
      { key: 'thiessen', name: 'Ole Thiessen', role: { de: 'Geschäftsführer', en: 'Managing Director' }, phone: '+49 40 555 8830' },
    ],
  },
  {
    key: 'wachau-weinlogistik',
    name: 'Wachau Weinlogistik GmbH',
    domain: 'wachau-weinlogistik.example',
    city: 'Krems',
    country: 'AT',
    industry: { de: 'Logistik', en: 'Logistics' },
    stage: 'lead',
    value: 9_480,
    owner: 'jonas',
    description: {
      de: 'Lager und Zustellung für 60 Winzer. Möchte Tourenplanung und Kundenportal für Abholtermine.',
      en: 'Storage and delivery for 60 winemakers. Wants route planning and a customer portal for pick-ups.',
    },
    contacts: [
      { key: 'schmidl', name: 'Barbara Schmidl', role: { de: 'Prokuristin', en: 'Authorised Officer' }, phone: '+43 2732 555 150' },
    ],
  },
  {
    key: 'steirische-waerme',
    name: 'Steirische Wärmeversorgung GmbH',
    domain: 'steirische-waerme.example',
    city: 'Graz',
    country: 'AT',
    industry: { de: 'Fernwärme', en: 'District heating' },
    stage: 'negotiation',
    value: 61_200,
    owner: 'lena',
    description: {
      de: 'Fernwärmeversorger mit 18.000 Anschlüssen. Verhandlung über Laufzeit und Einführungsrabatt, Entscheidung im Aufsichtsrat im Dezember.',
      en: 'District heating supplier with 18,000 connections. Negotiating term and an introductory discount, board decision in December.',
    },
    contacts: [
      { key: 'temmel', name: 'Mag. Ulrike Temmel', role: { de: 'Kaufmännische Geschäftsführerin', en: 'Commercial Director' }, phone: '+43 316 555 610' },
      { key: 'hirschmann', name: 'Gernot Hirschmann', role: { de: 'Leiter Instandhaltung', en: 'Head of Maintenance' }, phone: '+43 316 555 611' },
    ],
  },
  {
    key: 'mayrhofer-druck',
    name: 'Druckerei Mayrhofer GmbH',
    domain: 'druckerei-mayrhofer.example',
    city: 'Steyr',
    country: 'AT',
    industry: { de: 'Druck', en: 'Printing' },
    stage: 'lost',
    value: null,
    owner: 'jonas',
    hidden: true,
    description: {
      de: 'Betrieb 2025 eingestellt. Archiviert.',
      en: 'Ceased trading in 2025. Archived.',
    },
    contacts: [
      { key: 'mayrhofer', name: 'Karl Mayrhofer', role: { de: 'Inhaber', en: 'Owner' }, phone: '+43 7252 555 900' },
    ],
  },
  {
    key: 'allgaeu-textil',
    name: 'Allgäu Textilreinigung GmbH',
    domain: 'allgaeu-textil.example',
    city: 'Kempten',
    country: 'DE',
    industry: { de: 'Dienstleistung', en: 'Services' },
    stage: 'lead',
    value: null,
    owner: 'sophie',
    hidden: true,
    description: {
      de: 'Doppelt angelegt, siehe neuer Datensatz. Archiviert.',
      en: 'Created twice, see the newer record. Archived.',
    },
    contacts: [],
  },
];

/** `Mag. Bernhard Pichler` → `bernhard.pichler@<domain>`, as world.ts spells it. */
function contactEmail(name: string, domain: string): string {
  const plain = name
    .replace(/^(Dr\.|Mag\.|DI)\s+/u, '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/ß/gu, 'ss')
    .toLowerCase()
    .split(/\s+/u);
  return `${plain[0]}.${plain[plain.length - 1]}@${domain}`;
}

function personId(world: DemoWorld, key: string): string | null {
  const people = world.tables.people as Record<string, { key: string; userId: string }> | undefined;
  const resolved = DEMO_PACK.aliases[key] ?? key;
  return Object.values(people ?? {}).find((person) => person.key === resolved)?.userId ?? null;
}

export function seedCrm(world: DemoWorld, ctx: DemoSeedContext): void {
  const teamId = ctx.ids.uuid(`team:${ctx.team.key}`);
  const companies: Record<string, CrmCompanyRow> = {};
  const contacts: Record<string, CrmContactRow> = {};

  const addCompany = (
    input: {
      key: string;
      name: string;
      domain: string;
      city: string;
      country: 'AT' | 'DE';
      industry: DemoText;
      stage: CrmStageKey;
      value: number | null;
      owner: string;
      hidden?: boolean;
      description: DemoText;
    },
    index: number
  ) => {
    const id = ctx.ids.uuid(`company:${input.key}`);
    const createdDaysAgo = 40 + ((index * 37) % 420);
    const lastDaysAgo = (index * 3) % 19;
    companies[id] = {
      id,
      key: input.key,
      teamId,
      name: input.name,
      description: ctx.text(input.description),
      domains: [
        {
          id: ctx.ids.uuid(`company-domain:${input.key}`),
          domain: input.domain,
          createdAt: ctx.at({ days: -createdDaysAgo }),
        },
      ],
      emailSync: !input.hidden,
      hidden: input.hidden ?? false,
      city: input.city,
      country: input.country,
      industry: ctx.text(input.industry),
      stage: input.stage,
      ownerId: personId(world, input.owner),
      revenue: input.value,
      lastInteraction: ctx.at({ days: -lastDaysAgo, hours: -((index * 5) % 9) }),
      createdAt: ctx.at({ days: -createdDaysAgo }),
      updatedAt: ctx.at({ days: -lastDaysAgo, hours: -2 }),
      viewedAt: index % 3 === 0 ? ctx.at({ days: -lastDaysAgo, hours: -1 }) : null,
    };
    return id;
  };

  const addContact = (
    companyId: string,
    companyKey: string,
    contact: { key: string; name: string; email: string; role: DemoText; phone: string },
    index: number,
    hidden: boolean
  ) => {
    const id = ctx.ids.uuid(`crm-contact:${companyKey}:${contact.key}`);
    const firstDaysAgo = 30 + ((index * 23) % 300);
    const lastDaysAgo = (index * 2) % 24;
    contacts[id] = {
      id,
      teamId,
      companyId,
      name: contact.name,
      emails: [contact.email.toLowerCase()],
      phones: [{ phone: contact.phone, source: 'manual' }],
      position: ctx.text(contact.role),
      hidden,
      firstInteraction: ctx.at({ days: -firstDaysAgo }),
      lastInteraction: ctx.at({ days: -lastDaysAgo, hours: -((index * 7) % 10) }),
      createdAt: ctx.at({ days: -firstDaysAgo }),
      updatedAt: ctx.at({ days: -lastDaysAgo }),
      viewedAt: index % 4 === 0 ? ctx.at({ days: -lastDaysAgo }) : null,
    };
  };

  let companyIndex = 0;
  let contactIndex = 0;
  for (const company of ctx.companies) {
    const id = addCompany(
      {
        key: company.key,
        name: company.name,
        domain: company.domain,
        city: company.city,
        country: company.country,
        industry: company.industry,
        stage: STAGE_OF[company.stage],
        value: company.pipelineValueEur,
        owner: OWNER_OF[company.key] ?? 'sophie',
        description: DESCRIPTIONS[company.key] ?? company.status,
      },
      companyIndex++
    );
    for (const contact of company.contacts) {
      addContact(id, company.key, contact, contactIndex++, false);
    }
  }
  for (const company of EXTRA_COMPANIES) {
    const id = addCompany(company, companyIndex++);
    for (const contact of company.contacts) {
      addContact(
        id,
        company.key,
        { ...contact, email: contactEmail(contact.name, company.domain) },
        contactIndex++,
        company.hidden ?? false
      );
    }
  }

  // A freelancer and a consultant without a company, as CRMs collect them.
  const loose = [
    {
      key: 'freelance-design',
      name: 'Jana Vogl',
      email: 'jana.vogl@gmx.at',
      role: { de: 'Freie UX-Beraterin', en: 'Freelance UX consultant' },
      phone: '+43 664 555 3101',
    },
    {
      key: 'interim-cfo',
      name: 'Robert Zach',
      email: 'robert.zach@gmail.com',
      role: { de: 'Interim-CFO, Netzwerkkontakt', en: 'Interim CFO, network contact' },
      phone: '+43 676 555 2240',
    },
  ];
  for (const contact of loose) {
    const id = ctx.ids.uuid(`crm-contact:none:${contact.key}`);
    contacts[id] = {
      id,
      teamId,
      companyId: null,
      name: contact.name,
      emails: [contact.email],
      phones: [{ phone: contact.phone, source: 'manual' }],
      position: ctx.text(contact.role),
      hidden: false,
      firstInteraction: ctx.at({ days: -120 }),
      lastInteraction: ctx.at({ days: -9 }),
      createdAt: ctx.at({ days: -120 }),
      updatedAt: ctx.at({ days: -9 }),
      viewedAt: null,
    };
  }

  world.tables[CRM_TABLES.companies] = companies;
  world.tables[CRM_TABLES.contacts] = contacts;

  const blocked: CrmBlockedDomainRow[] = [
    { id: ctx.ids.uuid('crm-blocked:newsletter'), domain: 'newsletter-versand.example', createdAt: ctx.at({ days: -60 }) },
    { id: ctx.ids.uuid('crm-blocked:jobs'), domain: 'jobportal-austria.example', createdAt: ctx.at({ days: -32 }) },
  ];
  world.tables[CRM_TABLES.blockedDomains] = Object.fromEntries(
    blocked.map((row) => [row.id, row])
  );
  world.tables[CRM_TABLES.excludedThreads] = {};

  const settings: CrmSettings = {
    closedStageKeys: ['won', 'lost'],
    deleteRecordsRole: 'admin',
    editStagesRole: 'admin',
    moveClosedDealsRole: 'admin',
    excludePersonalEmails: true,
    teamViews: [],
    defaultTeamViewId: null,
  };
  world.kv[CRM_KV.settings] = settings;

  const privacy: CrmPrivacy = {
    enabled: true,
    personalDomains: ['privat-familie.example'],
    teamDomains: ['mitbewerber-software.example'],
  };
  world.kv[CRM_KV.privacy] = privacy;
}

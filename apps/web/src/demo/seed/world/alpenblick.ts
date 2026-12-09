/**
 * The default cast: Alpenblick Software GmbH in Vienna and its twelve people,
 * which every seed was written for. Everything here is invented. The Original
 * Macro demo and every kit without a world of its own show this world, and
 * its output must not change: saved worlds of visitors depend on it.
 */
import { buildPerson } from './person';
import type { DemoPersonInput, DemoTeam, DemoWorldPack } from './types';

export const ALPENBLICK_DOMAIN = 'alpenblick.example';

const TEAM: DemoTeam = {
  key: 'alpenblick',
  name: 'Alpenblick Software GmbH',
  shortName: 'Alpenblick',
  taskPrefix: 'ALP',
  // Never the Macro staff slug (`MACRO`), which unlocks internal pages.
  slug: 'ALPENBLICK',
  domain: ALPENBLICK_DOMAIN,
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

function person(input: DemoPersonInput) {
  return buildPerson(ALPENBLICK_DOMAIN, input);
}

/** The twelve people of Alpenblick. `people[0]` is the signed-in user. */
const PEOPLE = [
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

const NEW_HIRE = person({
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

export const ALPENBLICK_PACK: DemoWorldPack = {
  id: 'alpenblick',
  domain: ALPENBLICK_DOMAIN,
  team: TEAM,
  people: PEOPLE,
  newHire: NEW_HIRE,
  aliases: {},
  noCrmAccess: ['felix'],
  pendingInvite: `paul.lechner@${ALPENBLICK_DOMAIN}`,
  signatureFooter: {
    de: 'Alpenblick Software GmbH · Mariahilfer Straße 47 · 1060 Wien',
    en: 'Alpenblick Software GmbH · Mariahilfer Straße 47 · 1060 Vienna, Austria',
  },
  mailLogo: true,
  siteCard: {
    de: {
      title: 'Alpenblick Cloud – Einsatzplanung für Mittelstand und Stadtwerke',
      description:
        'Plantafel, Techniker-App und Kundenportal. Hosting in Deutschland.',
    },
    en: {
      title:
        'Alpenblick Cloud – field scheduling for mid-sized companies and utilities',
      description:
        'Planning board, technician app and customer portal. Hosted in Germany.',
    },
  },
  kitIds: [],
};

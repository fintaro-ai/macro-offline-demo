/**
 * The Kira brand's world: the team shown on the company's public team page,
 * as a snapshot of 2026-12-09. First names and the public role text only:
 * no surnames (except the signed-in user's own), no photos (initials
 * avatars), no phone numbers from the page, mailboxes on `.example`, and no
 * statement about anyone beyond that role text. Two shared accounts
 * (`shared`) act in the example day instead of a real colleague. The seeds were written for
 * twelve people, so three of their keys stand in for a colleague who holds
 * the same seat (`aliases`); the office dog and the house AI are not people
 * of this table (the house AI is the call agent's account, `houseAi`).
 *
 * Seed keys keep the default cast's spelling (`lena` is the signed-in
 * user's key) so every id derived from a key stays stable.
 */
import { FINTARO_KIT_IDS, KIRA_KIT_IDS } from '../../agent/persona/persona';
import { ALPENBLICK_PACK } from './alpenblick';
import { buildPerson } from './person';
import type { DemoPersonInput, DemoTeam, DemoWorldPack } from './types';

export const KIRA_DOMAIN = 'kira.example';

const TEAM: DemoTeam = {
  key: 'kira',
  name: 'KIRA',
  shortName: 'KIRA',
  taskPrefix: 'KIRA',
  // Never the Macro staff slug (`MACRO`), which unlocks internal pages.
  slug: 'KIRA',
  domain: KIRA_DOMAIN,
  city: '',
  description: {
    de: 'KI für Unternehmen: Vektordatenbank (Unternehmensgedächtnis), KI-Unternehmensplattform, Prozessautomation, Onlinekurse, Beratung & Training und SecureSuite. Im Team auch Frida, Head of Woof.',
    en: 'AI for companies: vector database (company memory), AI business platform, process automation, online courses, consulting & training and SecureSuite. The team also includes Frida, Head of Woof.',
  },
  plans: ALPENBLICK_PACK.team.plans,
  groups: ALPENBLICK_PACK.team.groups,
};

/** The same day for everyone: the page says nothing about tenure. */
const JOINED_DAYS_AGO = 365;

function person(input: Omit<DemoPersonInput, 'location' | 'joinedDaysAgo'>) {
  return buildPerson(KIRA_DOMAIN, {
    ...input,
    location: '',
    joinedDaysAgo: JOINED_DAYS_AGO,
  });
}

/** `people[0]` is the signed-in user (the founder, who gives the own surname). */
const PEOPLE = [
  person({
    key: 'lena',
    localPart: 'gabriel.scurtu',
    firstName: 'Gabriel',
    lastName: 'Scurtu',
    role: { de: 'Gründer & Tech-Visionär', en: 'Founder & Tech Visionary' },
    groups: ['management'],
    phone: '+49 555 0101',
    teamRole: 'owner',
    seatPlan: 'max',
  }),
  person({
    key: 'max',
    localPart: 'kejsi',
    firstName: 'Kejsi',
    lastName: '',
    role: { de: 'AI Engineer', en: 'AI Engineer' },
    groups: ['product'],
    phone: '+49 555 0102',
    teamRole: 'admin',
    seatPlan: 'max',
  }),
  person({
    key: 'sophie',
    localPart: 'jens',
    firstName: 'Jens',
    lastName: '',
    role: {
      de: 'Partner & Co-Founder',
      en: 'Partner & Co-Founder',
    },
    groups: ['management', 'sales'],
    phone: '+49 555 0103',
    teamRole: 'admin',
    seatPlan: 'business',
  }),
  person({
    key: 'jonas',
    localPart: 'michael',
    firstName: 'Michael',
    lastName: '',
    role: { de: 'Projektmanager', en: 'Project Manager' },
    groups: ['success'],
    phone: '+49 555 0104',
    teamRole: 'member',
    seatPlan: 'business',
  }),
  person({
    key: 'lukas',
    localPart: 'jakob',
    firstName: 'Jakob',
    lastName: '',
    role: {
      de: 'Produkt & KI-Flüsterer',
      en: 'Product & AI Whisperer',
    },
    groups: ['product', 'marketing'],
    phone: '+49 555 0105',
    teamRole: 'member',
    seatPlan: 'business',
  }),
  person({
    key: 'david',
    localPart: 'egle',
    firstName: 'Egle',
    lastName: '',
    role: { de: 'AI Engineer', en: 'AI Engineer' },
    groups: ['product'],
    phone: '+49 555 0106',
    teamRole: 'member',
    seatPlan: 'max',
  }),
  person({
    key: 'elif',
    localPart: 'patrick',
    firstName: 'Patrick',
    lastName: '',
    role: { de: 'App-Entwickler', en: 'App Developer' },
    groups: ['product'],
    phone: '+49 555 0107',
    teamRole: 'member',
    seatPlan: 'business',
  }),
  person({
    key: 'miriam',
    localPart: 'doris',
    firstName: 'Doris',
    lastName: '',
    role: {
      de: 'Backoffice & Kundenservice',
      en: 'Back Office & Customer Service',
    },
    groups: ['people', 'finance'],
    phone: '+49 555 0108',
    teamRole: 'admin',
    seatPlan: 'business',
  }),
  person({
    key: 'felix',
    localPart: 'barbara',
    firstName: 'Barbara',
    lastName: '',
    role: { de: 'AI Engineer', en: 'AI Engineer' },
    groups: ['product'],
    phone: '+49 555 0109',
    teamRole: 'member',
    seatPlan: 'premium',
  }),
  // The example day's own cast (`../kira-day/`): it says what a colleague
  // does without putting words into the mouth of a real one.
  person({
    key: 'technik',
    localPart: 'technik',
    firstName: 'Technik',
    lastName: '',
    role: { de: 'Gemeinsames Konto', en: 'Shared account' },
    groups: ['product'],
    phone: '+49 555 0111',
    teamRole: 'member',
    seatPlan: 'business',
    shared: true,
  }),
  person({
    key: 'betreuung',
    localPart: 'betreuung',
    firstName: 'Betreuung',
    lastName: '',
    role: { de: 'Gemeinsames Konto', en: 'Shared account' },
    groups: ['success'],
    phone: '+49 555 0112',
    teamRole: 'member',
    seatPlan: 'business',
    shared: true,
  }),
];

/** An invented newcomer for `?demo-start=onboarding`: not on the public page. */
const NEW_HIRE = buildPerson(KIRA_DOMAIN, {
  key: 'clara',
  localPart: 'clara',
  firstName: 'Clara',
  lastName: '',
  role: { de: 'Neu im Team', en: 'New to the team' },
  location: '',
  groups: ['sales'],
  phone: '+49 555 0110',
  teamRole: 'member',
  seatPlan: 'business',
  joinedDaysAgo: 0,
});

export const KIRA_PACK: DemoWorldPack = {
  id: 'kira',
  domain: KIRA_DOMAIN,
  team: TEAM,
  people: PEOPLE,
  newHire: NEW_HIRE,
  // Finance, support lead and marketing were three more people in the seeds.
  aliases: { anna: 'miriam', tobias: 'jonas', katharina: 'lukas' },
  noCrmAccess: ['felix'],
  pendingInvite: `neu@${KIRA_DOMAIN}`,
  signatureFooter: {
    de: 'KIRA',
    en: 'KIRA',
  },
  mailLogo: false,
  siteCard: {
    de: {
      title: 'KIRA – KI für Unternehmen',
      description: TEAM.description.de,
    },
    en: { title: 'KIRA – AI for companies', description: TEAM.description.en },
  },
  // Public role text only, written without pronouns.
  blurbs: {
    lena: 'Gründer und Tech-Visionär. Sieht Geschäftsführung, Projekte und Allgemeines.',
    max: 'AI Engineer für Vektordatenbanken, Integrationen und Workflows. Richtet den Arbeitsplatz ein und gibt frei.',
    sophie: 'Partner und Co-Founder. Angebote, Kunden und Pipeline.',
    jonas: 'Projektmanager. Plant und begleitet Projekte.',
    lukas:
      'Produkt und KI-Flüsterer: testet KI-Werkzeuge, moderiert Live-Fragerunden und schult Teams.',
    david: 'AI Engineer: baut und testet KI-Agenten.',
    elif: 'App-Entwickler.',
    miriam: 'Backoffice und Kundenservice.',
    felix: 'AI Engineer: verbindet Modelle mit Unternehmensdaten.',
    technik: 'Gemeinsames Konto für Fragen an die Technik.',
    betreuung: 'Gemeinsames Konto für die Betreuung der Kunden.',
    clara: 'Neu im Team.',
  },
  houseAi: {
    personaId: 'kira',
    role: { de: 'Haus-KI', en: 'House AI' },
  },
  kitIds: KIRA_KIT_IDS,
  // Fintaro's finance page, training chapters and kits.
  omits: {
    nav: ['finance'],
    routes: ['finance'],
    chapters: ['fintaro-angebot', 'fintaro-postfach', 'fintaro-termin'],
    commands: ['fintaro-offer', 'fintaro-inbox', 'fintaro-booking'],
    kits: FINTARO_KIT_IDS,
  },
  rewrite: {
    from: {
      domain: ALPENBLICK_PACK.domain,
      people: [...ALPENBLICK_PACK.people, ALPENBLICK_PACK.newHire],
      teamName: ALPENBLICK_PACK.team.name,
      taskPrefix: ALPENBLICK_PACK.team.taskPrefix,
    },
  },
};

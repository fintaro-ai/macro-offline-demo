import type { Lead, LeadProfile } from '../types';
import { foundNote, scoredNote } from './shared';

/**
 * The creative world: the leads are studios, publishers and agencies that
 * keep a brand consistent across many people. All companies and mailboxes are
 * invented.
 */
const leads: readonly Lead[] = [
  {
    n: 1,
    company: 'Atelier Zirbe',
    city: 'Innsbruck',
    country: 'AT',
    industry: { de: 'Designstudio', en: 'Design studio' },
    employees: 12,
    score: 89,
    fit: 'high',
    contactRole: { de: 'Kreativleitung', en: 'Creative Director' },
    email: 'studio@atelier-zirbe.example',
    reason: {
      de: 'Studio mit mehreren Kundenmarken, Farben und Schriften liegen in vielen Dateien verstreut.',
      en: 'Studio with several client brands, colours and fonts are scattered across many files.',
    },
    subject: {
      de: 'Ein Design-System für alle Marken Ihres Studios',
      en: 'One design system for all your studio brands',
    },
    body: {
      de: 'Guten Tag,\nAtelier Zirbe betreut mehrere Kundenmarken. In unserem Design-System liegen Farben, Schriften und Logos für jede Marke an einem Ort. Wir zeigen es Ihnen gern in 20 Minuten.',
      en: 'Hello,\nAtelier Zirbe looks after several client brands. In our design system colours, fonts and logos for every brand live in one place. We would gladly show you in 20 minutes.',
    },
  },
  {
    n: 2,
    company: 'Studio Nebelhorn',
    city: 'Salzburg',
    country: 'AT',
    industry: { de: 'Branding', en: 'Branding' },
    employees: 9,
    score: 82,
    fit: 'high',
    contactRole: { de: 'Geschäftsführung', en: 'Managing Director' },
    email: 'hallo@studio-nebelhorn.example',
    reason: {
      de: 'Kleines Team, das Markenrichtlinien oft per PDF verschickt und danach Korrekturen jagt.',
      en: 'Small team that often sends brand guidelines as PDFs and then chases corrections.',
    },
    subject: {
      de: 'Markenrichtlinien, die Ihre Kunden wirklich nutzen',
      en: 'Brand guidelines your clients actually use',
    },
    body: {
      de: 'Guten Tag,\nStudio Nebelhorn liefert Markenrichtlinien oft als PDF. In unserem Design-System bleiben sie lebendig, Ihre Kunden sehen immer den aktuellen Stand. Darf ich Ihnen das zeigen?',
      en: 'Hello,\nStudio Nebelhorn often delivers brand guidelines as a PDF. In our design system they stay alive and your clients always see the latest version. May I show you?',
    },
  },
  {
    n: 3,
    company: 'Kornblume Verlag',
    city: 'Wien',
    country: 'AT',
    industry: { de: 'Verlag', en: 'Publishing' },
    employees: 26,
    score: 68,
    fit: 'medium',
    contactRole: { de: 'Leitung Herstellung', en: 'Head of Production' },
    email: 'redaktion@kornblume-verlag.example',
    reason: {
      de: 'Mehrere Reihen mit eigenem Look, Abstimmung zwischen Redaktion und Grafik läuft per E-Mail.',
      en: 'Several series with their own look, editors and designers coordinate by email.',
    },
    subject: {
      de: 'Ein gemeinsamer Look für alle Ihre Buchreihen',
      en: 'A shared look for all your book series',
    },
    body: {
      de: 'Guten Tag,\nKornblume Verlag pflegt mehrere Reihen mit eigenem Look. In unserem Design-System stimmen Redaktion und Grafik Vorlagen und Schriften an einem Ort ab. Haben Sie kurz Zeit für ein Gespräch?',
      en: 'Hello,\nKornblume Verlag maintains several series, each with its own look. In our design system editors and designers agree templates and fonts in one place. Do you have time for a short talk?',
    },
  },
  {
    n: 4,
    company: 'Werkstatt Fichtelgrün',
    city: 'Nürnberg',
    country: 'DE',
    industry: { de: 'Werbeagentur', en: 'Agency' },
    employees: 34,
    score: 91,
    fit: 'high',
    contactRole: { de: 'Leitung Design', en: 'Head of Design' },
    email: 'kontakt@werkstatt-fichtelgruen.example',
    reason: {
      de: 'Wachsende Agentur mit freien Teams, die Marken-Vorlagen immer wieder neu aufbauen.',
      en: 'Growing agency with freelance teams that keep rebuilding brand templates.',
    },
    subject: {
      de: 'Marken-Vorlagen einmal bauen, überall nutzen',
      en: 'Build brand templates once, use them everywhere',
    },
    body: {
      de: 'Guten Tag,\nbei Werkstatt Fichtelgrün arbeiten viele freie Teams an denselben Marken. Mit unserem Design-System bauen Sie Vorlagen einmal und nutzen sie in jedem Projekt. Zeigen wir es Ihnen?',
      en: 'Hello,\nmany freelance teams at Werkstatt Fichtelgrün work on the same brands. With our design system you build templates once and use them in every project. Shall we show you?',
    },
  },
  {
    n: 5,
    company: 'Hafenlicht Kommunikation',
    city: 'Bremen',
    country: 'DE',
    industry: { de: 'Kommunikation', en: 'Communications' },
    employees: 18,
    score: 73,
    fit: 'medium',
    contactRole: { de: 'Geschäftsführung', en: 'Managing Director' },
    email: 'info@hafenlicht-kommunikation.example',
    reason: {
      de: 'Kundenmaterial entsteht in vielen Formaten, ein einheitlicher Auftritt kostet Abstimmungszeit.',
      en: 'Client material comes in many formats, a consistent look costs coordination time.',
    },
    subject: {
      de: 'Ein einheitlicher Auftritt ohne endlose Abstimmung',
      en: 'A consistent look without endless back and forth',
    },
    body: {
      de: 'Guten Tag,\nHafenlicht Kommunikation erstellt Material für viele Kunden. Unser Design-System hält Farben, Schriften und Logos bereit, damit Ihr Auftritt ohne Rückfragen stimmt. Darf ich es vorführen?',
      en: 'Hello,\nHafenlicht Kommunikation produces material for many clients. Our design system keeps colours, fonts and logos ready so the look is right without follow-up questions. May I demo it?',
    },
  },
  {
    n: 6,
    company: 'Bergfink Interior',
    city: 'Luzern',
    country: 'CH',
    industry: { de: 'Interior Design', en: 'Interior design' },
    employees: 21,
    score: 84,
    fit: 'high',
    contactRole: { de: 'Inhaberschaft', en: 'Owner' },
    email: 'studio@bergfink-interior.example',
    reason: {
      de: 'Eigene Marke und Kundenprojekte, Präsentationen und Angebote sehen jedes Mal anders aus.',
      en: 'Own brand plus client projects, presentations and quotes look different every time.',
    },
    subject: {
      de: 'Präsentationen und Angebote im Stil Ihrer Marke',
      en: 'Presentations and quotes in your brand style',
    },
    body: {
      de: 'Guten Tag,\nBergfink Interior präsentiert Projekte und Angebote an viele Kunden. Mit unserem Design-System erscheinen sie stets im Stil Ihrer Marke. Wir zeigen Ihnen gern, wie einfach das geht.',
      en: 'Hello,\nBergfink Interior presents projects and quotes to many clients. With our design system they always appear in your brand style. We would gladly show you how simple that is.',
    },
  },
];

export const kiraProfile: LeadProfile = {
  id: 'kira',
  prompt: { de: 'Finde mir Leads', en: 'Find me leads' },
  intro: {
    de: 'Ich teile die Suche auf mehrere Agenten auf.',
    en: 'I am splitting the search across several agents.',
  },
  sessionName: { de: 'Leads finden', en: 'Find leads' },
  databaseName: { de: 'Leads', en: 'Leads' },
  leads,
  foundNote,
  scoredNote,
  closing: {
    de: 'Fertig: {{count}} Studios und Marken stehen als Leads in der Datenbank {{link}}. Die Anschreiben liegen als Entwürfe in Ihrem Postfach, es wurde nichts versendet.',
    en: 'Done: {{count}} studios and brands are in the database {{link}} as leads. The outreach drafts are in your mailbox and nothing was sent.',
  },
};

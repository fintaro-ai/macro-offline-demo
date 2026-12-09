import type { Lead, LeadProfile } from '../types';
import { foundNote, scoredNote } from './shared';

/**
 * The default world: the software company of the demo seed (field scheduling,
 * maintenance and a customer portal) looks for trades and service businesses
 * in Austria, Germany and Switzerland. All companies and mailboxes are invented.
 */
const leads: readonly Lead[] = [
  {
    n: 1,
    company: 'Talgrund Haustechnik',
    city: 'Salzburg',
    country: 'AT',
    industry: { de: 'Heizung und Sanitär', en: 'Heating and plumbing' },
    employees: 28,
    score: 88,
    fit: 'high',
    contactRole: { de: 'Geschäftsführung', en: 'Managing Director' },
    email: 'vertrieb@talgrund-haustechnik.example',
    reason: {
      de: 'Kleine Monteurteams mit vielen Wartungsterminen, noch ohne digitale Einsatzplanung.',
      en: 'Small fitter teams with many service visits and no digital scheduling yet.',
    },
    subject: {
      de: 'Einsatzplanung für Ihre Monteure in Salzburg',
      en: 'Scheduling for your fitters in Salzburg',
    },
    body: {
      de: 'Guten Tag,\nTalgrund Haustechnik betreut viele Heizungen im Raum Salzburg. Mit Alpenblick Cloud planen Sie Einsätze und Wartungen an einem Ort. Gern zeige ich es Ihnen in 20 Minuten.',
      en: 'Hello,\nTalgrund Haustechnik looks after many heating systems around Salzburg. With Alpenblick Cloud you plan jobs and maintenance in one place. I would be glad to show you in 20 minutes.',
    },
  },
  {
    n: 2,
    company: 'Mühlbach Gebäudeservice',
    city: 'Linz',
    country: 'AT',
    industry: { de: 'Gebäudeservice', en: 'Facility services' },
    employees: 64,
    score: 81,
    fit: 'high',
    contactRole: { de: 'Leitung Service', en: 'Head of Service' },
    email: 'office@muehlbach-gebaeudeservice.example',
    reason: {
      de: 'Viele Objekte und wechselnde Teams, Wartungspläne liegen in Tabellen.',
      en: 'Many sites and changing teams, maintenance plans live in spreadsheets.',
    },
    subject: {
      de: 'Wartungspläne für viele Objekte an einem Ort',
      en: 'Maintenance plans for many sites in one place',
    },
    body: {
      de: 'Guten Tag,\nMühlbach Gebäudeservice betreut viele Objekte in Linz. Alpenblick Cloud bündelt Wartungspläne, Teams und Kundenportal. Haben Sie diese Woche kurz Zeit für eine Vorführung?',
      en: 'Hello,\nMühlbach Gebäudeservice looks after many sites in Linz. Alpenblick Cloud brings maintenance plans, teams and a customer portal together. Do you have a moment this week for a demo?',
    },
  },
  {
    n: 3,
    company: 'Pongauer Elektro',
    city: 'St. Johann im Pongau',
    country: 'AT',
    industry: { de: 'Elektroinstallation', en: 'Electrical installation' },
    employees: 19,
    score: 67,
    fit: 'medium',
    contactRole: { de: 'Inhaberschaft', en: 'Owner' },
    email: 'info@pongauer-elektro.example',
    reason: {
      de: 'Kleiner Betrieb, Bedarf an Aufträgen und Rechnungen aus einer Hand, aber wenig Büropersonal.',
      en: 'Small business that needs jobs and invoices in one tool, but has little office staff.',
    },
    subject: {
      de: 'Aufträge und Rechnungen für Ihren Elektrobetrieb',
      en: 'Jobs and invoices for your electrical business',
    },
    body: {
      de: 'Guten Tag,\nPongauer Elektro hat im Pongau viel zu tun. Mit Alpenblick Cloud erfassen Ihre Monteure Aufträge am Handy, das Büro erstellt daraus die Rechnung. Darf ich Ihnen das zeigen?',
      en: 'Hello,\nPongauer Elektro is busy across the Pongau. With Alpenblick Cloud your fitters log jobs on their phones and the office turns them into invoices. May I show you how?',
    },
  },
  {
    n: 4,
    company: 'Ostwind Elektroservice',
    city: 'Dresden',
    country: 'DE',
    industry: { de: 'Elektrotechnik', en: 'Electrical engineering' },
    employees: 41,
    score: 92,
    fit: 'high',
    contactRole: { de: 'Leitung Disposition', en: 'Head of Dispatch' },
    email: 'vertrieb@ostwind-elektroservice.example',
    reason: {
      de: 'Wachsender Service mit Bereitschaft, die Disposition läuft noch per Telefon.',
      en: 'Growing service with on-call duty, dispatch still runs by phone.',
    },
    subject: {
      de: 'Disposition ohne Telefonketten in Dresden',
      en: 'Dispatch without phone chains in Dresden',
    },
    body: {
      de: 'Guten Tag,\nbei Ostwind Elektroservice wächst der Bereitschaftsdienst. Alpenblick Cloud verteilt Einsätze nach Standort und Qualifikation und informiert Ihre Kunden. Sprechen wir kurz darüber?',
      en: 'Hello,\non-call work is growing at Ostwind Elektroservice. Alpenblick Cloud assigns jobs by location and skills and keeps your customers informed automatically. Shall we talk briefly?',
    },
  },
  {
    n: 5,
    company: 'Seeblick Kältetechnik',
    city: 'Konstanz',
    country: 'DE',
    industry: {
      de: 'Kälte und Klima',
      en: 'Refrigeration and air conditioning',
    },
    employees: 33,
    score: 74,
    fit: 'medium',
    contactRole: { de: 'Technische Leitung', en: 'Technical Director' },
    email: 'service@seeblick-kaeltetechnik.example',
    reason: {
      de: 'Regelmäßige Wartungsverträge, Prüfnachweise werden noch von Hand geführt.',
      en: 'Recurring service contracts, inspection records are still kept by hand.',
    },
    subject: {
      de: 'Wartungsverträge und Prüfnachweise digital',
      en: 'Service contracts and inspection records, digitally',
    },
    body: {
      de: 'Guten Tag,\nSeeblick Kältetechnik führt Wartungen nach festen Intervallen durch. Alpenblick Cloud erinnert an Termine und legt Prüfnachweise automatisch ab. Ich zeige Ihnen gern, wie das aussieht.',
      en: 'Hello,\nSeeblick Kältetechnik services systems at fixed intervals. Alpenblick Cloud reminds you of due visits and files inspection records automatically. I would gladly show you how it looks.',
    },
  },
  {
    n: 6,
    company: 'Klarwasser Anlagenbau',
    city: 'Zürich',
    country: 'CH',
    industry: { de: 'Wasseraufbereitung', en: 'Water treatment' },
    employees: 52,
    score: 85,
    fit: 'high',
    contactRole: { de: 'Betriebsleitung', en: 'Operations Manager' },
    email: 'kontakt@klarwasser-anlagenbau.example',
    reason: {
      de: 'Anlagen bei Gemeinden und Industrie, Störungsmeldungen und Wartung brauchen ein gemeinsames Portal.',
      en: 'Plants at municipalities and industry, fault reports and service need a shared portal.',
    },
    subject: {
      de: 'Ein Kundenportal für Ihre Anlagen in der Schweiz',
      en: 'A customer portal for your plants in Switzerland',
    },
    body: {
      de: 'Guten Tag,\nKlarwasser Anlagenbau betreibt Anlagen bei Gemeinden und Industrie. Mit dem Kundenportal von Alpenblick Cloud melden Ihre Kunden Störungen selbst. Darf ich Ihnen das vorführen?',
      en: 'Hello,\nKlarwasser Anlagenbau runs plants for municipalities and industry. With the Alpenblick Cloud customer portal your customers report faults themselves. May I give you a demo?',
    },
  },
];

export const defaultProfile: LeadProfile = {
  id: 'default',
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
    de: 'Fertig: {{count}} Leads stehen in der Datenbank {{link}}. Die Anschreiben liegen als Entwürfe in Ihrem Postfach, es wurde nichts versendet.',
    en: 'Done: {{count}} leads are in the database {{link}}. The outreach drafts are in your mailbox and nothing was sent.',
  },
};

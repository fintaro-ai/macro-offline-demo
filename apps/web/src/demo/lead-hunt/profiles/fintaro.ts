import type { Lead, LeadProfile } from '../types';
import { foundNote, scoredNote } from './shared';

/**
 * The finance workspace world: the leads are finance teams and small fintechs
 * that work with documents, approvals and month-end close. All companies and
 * mailboxes are invented.
 */
const leads: readonly Lead[] = [
  {
    n: 1,
    company: 'Lindenhof Zahlungsdienste',
    city: 'Wien',
    country: 'AT',
    industry: { de: 'Zahlungsverkehr', en: 'Payments' },
    employees: 46,
    score: 90,
    fit: 'high',
    contactRole: { de: 'Leitung Finanzen', en: 'Head of Finance' },
    email: 'vertrieb@lindenhof-zahlungsdienste.example',
    reason: {
      de: 'Monatsabschluss mit vielen Freigaben, Belege und Abstimmungen liegen in getrennten Tools.',
      en: 'Month-end close with many approvals, receipts and reconciliations sit in separate tools.',
    },
    subject: {
      de: 'Freigaben und Belege für Ihren Monatsabschluss',
      en: 'Approvals and receipts for your month-end close',
    },
    body: {
      de: 'Guten Tag,\nbei Lindenhof Zahlungsdienste laufen viele Freigaben zusammen. In unserem Workspace liegen Belege, Abstimmungen und Kommentare an einem Ort. Wir zeigen Ihnen das gern in 20 Minuten.',
      en: 'Hello,\nmany approvals come together at Lindenhof Zahlungsdienste. In our workspace receipts, reconciliations and comments live in one place. We would gladly show you in 20 minutes.',
    },
  },
  {
    n: 2,
    company: 'Almtal Treuhand',
    city: 'Gmunden',
    country: 'AT',
    industry: { de: 'Treuhand', en: 'Fiduciary services' },
    employees: 14,
    score: 78,
    fit: 'medium',
    contactRole: { de: 'Geschäftsführung', en: 'Managing Director' },
    email: 'office@almtal-treuhand.example',
    reason: {
      de: 'Kleine Kanzlei mit vielen Mandanten, Unterlagen kommen per E-Mail und gehen verloren.',
      en: 'Small firm with many clients, documents arrive by email and get lost.',
    },
    subject: {
      de: 'Mandantenunterlagen geordnet an einem Ort',
      en: 'Client documents organised in one place',
    },
    body: {
      de: 'Guten Tag,\nAlmtal Treuhand erhält Unterlagen von vielen Mandanten. In unserem Workspace sammeln Sie diese pro Mandat, mit klarem Status und Kommentaren. Darf ich Ihnen zeigen, wie das aussieht?',
      en: 'Hello,\nAlmtal Treuhand receives documents from many clients. In our workspace you collect them per client, with a clear status and comments. May I show you how that looks?',
    },
  },
  {
    n: 3,
    company: 'Kaiserquai Leasing',
    city: 'Graz',
    country: 'AT',
    industry: { de: 'Leasing', en: 'Leasing' },
    employees: 37,
    score: 83,
    fit: 'high',
    contactRole: {
      de: 'Leitung Vertragsverwaltung',
      en: 'Head of Contract Management',
    },
    email: 'vertrieb@kaiserquai-leasing.example',
    reason: {
      de: 'Viele Verträge mit Fristen, Verlängerungen werden noch per Kalender verfolgt.',
      en: 'Many contracts with deadlines, renewals are still tracked in calendars.',
    },
    subject: {
      de: 'Vertragsfristen im Blick, Verlängerungen nie verpasst',
      en: 'Contract deadlines in view, no renewal missed',
    },
    body: {
      de: 'Guten Tag,\nKaiserquai Leasing verwaltet viele Verträge mit festen Fristen. Unser Workspace erinnert Ihr Team an Verlängerungen und hält jede Änderung nachvollziehbar fest. Sprechen wir kurz darüber?',
      en: 'Hello,\nKaiserquai Leasing manages many contracts with fixed deadlines. Our workspace reminds your team of renewals and keeps every change traceable. Shall we talk briefly?',
    },
  },
  {
    n: 4,
    company: 'Rheinbogen Finanzservice',
    city: 'Köln',
    country: 'DE',
    industry: { de: 'Finanzdienstleistungen', en: 'Financial services' },
    employees: 85,
    score: 94,
    fit: 'high',
    contactRole: { de: 'Leitung Controlling', en: 'Head of Controlling' },
    email: 'vertrieb@rheinbogen-finanzservice.example',
    reason: {
      de: 'Mehrere Teams erstellen Berichte getrennt, Zahlen und Kommentare müssen zusammenlaufen.',
      en: 'Several teams build reports separately, figures and comments need to come together.',
    },
    subject: {
      de: 'Berichte, Zahlen und Kommentare in einem Dokument',
      en: 'Reports, figures and comments in one document',
    },
    body: {
      de: 'Guten Tag,\nbei Rheinbogen Finanzservice entstehen Berichte in mehreren Teams. In unserem Workspace arbeiten alle am selben Dokument, mit Zahlen, Kommentaren und Freigabe. Ich zeige es Ihnen gern.',
      en: 'Hello,\nreports at Rheinbogen Finanzservice are built by several teams. In our workspace everyone works in the same document, with figures, comments and approval. I would gladly show you.',
    },
  },
  {
    n: 5,
    company: 'Elbstrand Factoring',
    city: 'Hamburg',
    country: 'DE',
    industry: { de: 'Factoring', en: 'Factoring' },
    employees: 22,
    score: 71,
    fit: 'medium',
    contactRole: { de: 'Geschäftsführung', en: 'Managing Director' },
    email: 'info@elbstrand-factoring.example',
    reason: {
      de: 'Ankaufprüfungen brauchen schnelle Rückfragen im Team, heute per Chat und E-Mail verstreut.',
      en: 'Purchase checks need quick team questions, today scattered across chat and email.',
    },
    subject: {
      de: 'Rückfragen zu Ankäufen ohne Suchen im Postfach',
      en: 'Questions on purchases without digging through email',
    },
    body: {
      de: 'Guten Tag,\nbei Elbstrand Factoring müssen Ankaufprüfungen schnell gehen. In unserem Workspace klären Sie Rückfragen direkt am Vorgang, statt in Chat und Postfach zu suchen. Haben Sie kurz Zeit?',
      en: 'Hello,\npurchase checks at Elbstrand Factoring have to be quick. In our workspace you settle questions right on the case instead of searching chat and inbox. Do you have a moment?',
    },
  },
  {
    n: 6,
    company: 'Seefeld Vermögensverwaltung',
    city: 'Zürich',
    country: 'CH',
    industry: { de: 'Vermögensverwaltung', en: 'Asset management' },
    employees: 31,
    score: 86,
    fit: 'high',
    contactRole: { de: 'Leitung Operations', en: 'Head of Operations' },
    email: 'kontakt@seefeld-vermoegensverwaltung.example',
    reason: {
      de: 'Anlagekomitees brauchen Protokolle und Beschlüsse, die sich später sauber finden lassen.',
      en: 'Investment committees need minutes and decisions that are easy to find later.',
    },
    subject: {
      de: 'Protokolle und Beschlüsse Ihres Anlagekomitees',
      en: 'Minutes and decisions of your investment committee',
    },
    body: {
      de: 'Guten Tag,\nbei Seefeld Vermögensverwaltung tagen Anlagekomitees regelmäßig. Unser Workspace hält Protokolle und Beschlüsse fest und macht sie später schnell auffindbar. Darf ich Ihnen das vorführen?',
      en: 'Hello,\ninvestment committees meet regularly at Seefeld Vermögensverwaltung. Our workspace records minutes and decisions and makes them easy to find later. May I give you a demo?',
    },
  },
];

export const fintaroProfile: LeadProfile = {
  id: 'fintaro',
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
    de: 'Fertig: {{count}} Finanzteams stehen als Leads in der Datenbank {{link}}. Die Anschreiben liegen als Entwürfe in Ihrem Postfach, es wurde nichts versendet.',
    en: 'Done: {{count}} finance teams are in the database {{link}} as leads. The outreach drafts are in your mailbox and nothing was sent.',
  },
};

import type { LiveText } from '../live-edit/types';

export type LeadProfileId = 'default' | 'fintaro' | 'kira';
export type LeadCountry = 'AT' | 'DE' | 'CH';
export type LeadFit = 'high' | 'medium';

export type Lead = {
  /** 1..6, stable in every run, language and profile. */
  n: number;
  company: string; // proper name, never translated
  city: string;
  country: LeadCountry;
  industry: LiveText;
  employees: number;
  score: number; // 0..100
  fit: LeadFit;
  contactRole: LiveText;
  /** Reserved `.example` role mailbox; the only contact data in the demo. */
  email: string;
  /** One line for the session note ("why it fits"). */
  reason: LiveText;
  subject: LiveText;
  /** Plain text, \n between paragraphs; ends WITHOUT the signature ({{name}} line is added by the email writer). */
  body: LiveText;
};

export type LeadProfile = {
  id: LeadProfileId;
  prompt: LiveText; // the visitor's message
  intro: LiveText; // first assistant line
  sessionName: LiveText;
  databaseName: LiveText; // "Leads"
  leads: readonly Lead[]; // exactly 6, lite uses the first 3
  /** Session notes, composed per profile. */
  foundNote: (lead: Lead) => LiveText;
  scoredNote: (lead: Lead) => LiveText;
  /** Closing message; {{count}} placeholder replaced by the adapter, {{link}} by the markdown link to the database. */
  closing: LiveText;
};

/** Surfaces the visitor can be looking at. */
export type LeadSurface = 'session' | 'mail' | 'database';

/** The adapter-defined ops of the scenes (EditOp kinds). `lead` is Lead.n. */
export type LeadOp =
  | { kind: 'lead-show'; surface: LeadSurface }
  | { kind: 'lead-note'; text: LiveText } // free session line
  | { kind: 'lead-found'; lead: number } // session note + marks found
  | { kind: 'lead-score'; lead: number } // session note
  | { kind: 'lead-draft-open'; lead: number } // creates the draft (recipient, empty text)
  | { kind: 'lead-draft-done'; lead: number } // final exact flush, never sends
  | { kind: 'lead-db-create' } // schema only, empty
  | { kind: 'lead-db-row'; lead: number; phase: 'base' | 'rest' }
  | { kind: 'lead-close' }; // closing message, settles the turn
// Typed text uses the standard ops with targets `subject:<n>` and `body:<n>`.
// `move` steps use PresencePosition.target `draft:<n>` (row of that draft in the Drafts list).

export type LeadHuntIds = {
  file: string;
  session: string;
  database: string;
  table: string;
  thread: (n: number) => string;
  draft: (n: number) => string;
  row: (n: number) => string;
};

/**
 * The viewer's favorites, in sidebar order: one entry per kind of item a
 * presenter can open from Favorites (a chat session first, then Word, PDF,
 * Excel, Macro sheet, deck, note, canvas; the design files: image, SVG,
 * Photoshop, Illustrator, Figma; video, agent page (artifact), HTML page, contract, code, folder,
 * project, database, form, channel, mail, call, company). This list is the
 * only source of seeded favorites; keys point to entities other seeds
 * create with the same ids in both languages.
 */

/** The kind of item a favorite demonstrates (one entry each). */
export type DriveFavoriteKind =
  | 'chat'
  | 'word'
  | 'pdf'
  | 'excel'
  | 'spreadsheet'
  | 'powerpoint'
  | 'markdown'
  | 'canvas'
  | 'image'
  | 'svg'
  | 'photoshop'
  | 'illustrator'
  | 'figma'
  | 'video'
  | 'agent-page'
  | 'html'
  | 'contract'
  | 'code'
  | 'folder'
  | 'task-project'
  | 'database'
  | 'form'
  | 'channel'
  | 'email-thread'
  | 'call'
  | 'crm-company';

/**
 * `DOCUMENT` keys are Drive item keys (`catalog.ts`), `PROJECT` keys Drive
 * folder keys; the rest are the keys of the seed that creates the entity
 * (`AGENT_SESSION`: the session key without its `ai:session:` prefix).
 */
export type DriveFavoriteSeed = {
  kind: DriveFavoriteKind;
  entityType:
    | 'DOCUMENT'
    | 'PROJECT'
    | 'AGENT_SESSION'
    | 'INITIATIVE'
    | 'DATABASE'
    | 'FORM'
    | 'CHANNEL'
    | 'EMAIL_THREAD'
    | 'CALL'
    | 'CRM_COMPANY';
  key: string;
};

export const DRIVE_FAVORITES: readonly DriveFavoriteSeed[] = [
  // The "DACH sales pipeline" chat (`seed/ai-agents-routines-search/agents.ts`,
  // three turns): a fixed session, so seeding never adds another one.
  { kind: 'chat', entityType: 'AGENT_SESSION', key: 'pipeline' },
  { kind: 'word', entityType: 'DOCUMENT', key: 'angebot-hofmann' },
  { kind: 'pdf', entityType: 'DOCUMENT', key: 'angebot-donautal-pdf' },
  { kind: 'excel', entityType: 'DOCUMENT', key: 'budget-kostenstellen' },
  { kind: 'spreadsheet', entityType: 'DOCUMENT', key: 'kennzahlen' },
  { kind: 'powerpoint', entityType: 'DOCUMENT', key: 'investor-update-q4' },
  { kind: 'markdown', entityType: 'DOCUMENT', key: 'roadmap-2027' },
  { kind: 'canvas', entityType: 'DOCUMENT', key: 'systemarchitektur' },
  { kind: 'image', entityType: 'DOCUMENT', key: 'messestand-entwurf' },
  { kind: 'svg', entityType: 'DOCUMENT', key: 'logo-2027' },
  { kind: 'photoshop', entityType: 'DOCUMENT', key: 'messebanner-hannover' },
  { kind: 'illustrator', entityType: 'DOCUMENT', key: 'logo-bogen-2027' },
  { kind: 'figma', entityType: 'DOCUMENT', key: 'kundenportal-app' },
  { kind: 'video', entityType: 'DOCUMENT', key: 'usability-test' },
  { kind: 'agent-page', entityType: 'DOCUMENT', key: 'management-cockpit' },
  { kind: 'html', entityType: 'DOCUMENT', key: 'artefakt-pipeline' },
  { kind: 'contract', entityType: 'DOCUMENT', key: 'rahmenvertrag-kaltenbach' },
  { kind: 'code', entityType: 'DOCUMENT', key: 'offline-sync' },
  { kind: 'folder', entityType: 'PROJECT', key: 'vertrieb' },
  { kind: 'task-project', entityType: 'INITIATIVE', key: 'r43' },
  { kind: 'database', entityType: 'DATABASE', key: 'release' },
  { kind: 'form', entityType: 'FORM', key: 'umfrage-q4' },
  { kind: 'channel', entityType: 'CHANNEL', key: 'vertrieb' },
  { kind: 'email-thread', entityType: 'EMAIL_THREAD', key: 'donautal-angebot' },
  { kind: 'call', entityType: 'CALL', key: 'donautal-demo' },
  { kind: 'crm-company', entityType: 'CRM_COMPANY', key: 'donautal' },
];

/** The id prefix (`ids.uuid('<prefix><key>')`) of each non-Drive type. */
export const FAVORITE_ID_PREFIX: Record<
  Exclude<DriveFavoriteSeed['entityType'], 'DOCUMENT' | 'PROJECT'>,
  string
> = {
  AGENT_SESSION: 'ai:session:',
  INITIATIVE: 'tpd:project:',
  DATABASE: 'tpd:db:',
  FORM: 'tpd:form:',
  CHANNEL: 'channel:',
  EMAIL_THREAD: 'email-thread:',
  CALL: 'call:',
  CRM_COMPANY: 'company:',
};

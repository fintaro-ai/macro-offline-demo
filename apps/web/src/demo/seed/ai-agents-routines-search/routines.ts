/**
 * Routines with their run history, routine ideas, the For you feed,
 * connections and runtimes for Lena's workspace.
 */
import type { DemoWorld } from '../../store/types';
import type { ConnectorRow } from '../../handlers/ai-agents-routines-search/cognition/connectors';
import { appConnector, CATALOG } from '../../handlers/ai-agents-routines-search/cognition/connectors';
import type { HarnessRow } from '../../handlers/ai-agents-routines-search/agents/roster';
import type {
  RoutineIdeaRow,
  RoutineRow,
  RoutineRunRow,
} from '../../handlers/ai-agents-routines-search/routines/routines';
import type {
  SuggestionRow,
  TopicDef,
} from '../../handlers/ai-agents-routines-search/routines/suggestions';
import { TABLES } from '../../handlers/ai-agents-routines-search/shared/tables';
import { EMAIL_TABLES, type EmailMessageRow } from '../../handlers/email/model';
import { kiraDay } from '../kira-day';
import type { DemoSeedContext } from '../registry';
import { ROUTINE_RUN_SESSIONS, sessionId } from './agents';

type Text = { de: string; en: string };

type RoutineSeed = {
  key: string;
  name: Text;
  description: Text;
  prompt: Text;
  trigger: Record<string, unknown>;
  enabled: boolean;
  listed: boolean;
  color: string;
  createdDays: number;
  /** Runs: days ago (+ hour of day) and whether they succeeded. */
  runs: { days: number; hours?: number; ok?: boolean; session?: string }[];
};

const ROUTINES: RoutineSeed[] = [
  {
    key: 'weekly',
    name: { de: 'Wochenbericht Vertrieb', en: 'Weekly sales report' },
    description: { de: 'Jeden Montag um 8:00: Pipeline, neue Leads und offene Angebote für #vertrieb.', en: 'Every Monday at 8:00: pipeline, new leads and open offers for #vertrieb.' },
    prompt: { de: 'Erstelle den Wochenbericht Vertrieb: Pipeline-Stand, neue Leads, offene Angebote und Risiken. Poste ihn in #vertrieb und erwähne Sophie Wagner.', en: 'Create the weekly sales report: pipeline status, new leads, open offers and risks. Post it in #vertrieb and mention Sophie Wagner.' },
    trigger: { type: 'cron', schedule: '0 0 8 * * MON', timezone: 'Europe/Vienna' },
    enabled: true,
    listed: true,
    color: 'blue',
    createdDays: 62,
    runs: [{ days: -6, hours: -3, session: ROUTINE_RUN_SESSIONS.weekly }, { days: -13, hours: -3 }, { days: -20, hours: -3 }, { days: -27, hours: -3 }, { days: -34, hours: -3, ok: false }],
  },
  {
    key: 'inbox',
    name: { de: 'Posteingang zusammenfassen', en: 'Summarize inbox' },
    description: { de: 'Täglich um 7:30: was über Nacht kam und was heute eine Antwort braucht.', en: 'Daily at 7:30: what came in overnight and what needs a reply today.' },
    prompt: { de: 'Fasse meinen Posteingang der letzten 24 Stunden zusammen und markiere, was heute eine Antwort braucht.', en: 'Summarize my inbox from the last 24 hours and flag what needs a reply today.' },
    trigger: { type: 'cron', schedule: '0 30 7 * * *', timezone: 'Europe/Vienna' },
    enabled: true,
    listed: false,
    color: 'green',
    createdDays: 40,
    runs: [{ days: 0, hours: -4, session: ROUTINE_RUN_SESSIONS.inbox }, { days: -1, hours: -4 }, { days: -2, hours: -4 }, { days: -3, hours: -4 }, { days: -4, hours: -4 }, { days: -5, hours: -4 }, { days: -6, hours: -4 }],
  },
  {
    key: 'offers',
    name: { de: 'Offene Angebote prüfen', en: 'Review open offers' },
    description: { de: 'Freitags um 9:00: Angebote ohne Antwort seit über 7 Tagen, mit Vorschlag zum Nachfassen.', en: 'Fridays at 9:00: offers without a reply for more than 7 days, with a follow-up suggestion.' },
    prompt: { de: 'Prüfe alle offenen Angebote und nenne die, bei denen wir nachfassen müssen. Schlage je eine kurze Nachfass-Mail vor.', en: 'Review all open offers and list the ones we need to follow up on. Suggest a short follow-up email for each.' },
    trigger: { type: 'cron', schedule: '0 0 9 * * FRI', timezone: 'Europe/Vienna' },
    enabled: true,
    listed: true,
    color: 'amber',
    createdDays: 30,
    runs: [{ days: -3, hours: -5, session: ROUTINE_RUN_SESSIONS.offers }, { days: -10, hours: -5 }, { days: -17, hours: -5 }],
  },
  {
    key: 'invoices',
    name: { de: 'Rechnungen an Buchhaltung', en: 'Invoices to finance' },
    description: { de: 'Wenn eine Rechnung eingeht: Kurzinfo an Anna Steiner und Ablage im Ordner Finanzen.', en: 'When an invoice arrives: a short note to Anna Steiner and filing in the Finance folder.' },
    prompt: { de: 'Wenn die eingegangene E-Mail eine Rechnung enthält, fasse Betrag, Fälligkeit und Lieferant zusammen und schicke die Info an Anna Steiner.', en: 'If the incoming email contains an invoice, summarise amount, due date and supplier and send the note to Anna Steiner.' },
    trigger: { type: 'events', filters: [{ events: ['email.message_received'] }] },
    enabled: true,
    listed: false,
    color: 'purple',
    createdDays: 21,
    runs: [{ days: -1, hours: -6 }, { days: -4, hours: -2 }, { days: -9, hours: -8 }],
  },
  {
    key: 'support',
    name: { de: 'Support-Anfragen triagieren', en: 'Triage support requests' },
    description: { de: 'Bei jeder neuen Nachricht in #support: Dringlichkeit bewerten und zuweisen.', en: 'On every new message in #support: rate urgency and assign.' },
    prompt: { de: 'Bewerte die neue Supportnachricht nach Dringlichkeit, schlage eine Antwort vor und weise sie Tobias Schmid oder Jonas Berger zu.', en: 'Rate the new support message by urgency, suggest a reply and assign it to Tobias Schmid or Jonas Berger.' },
    trigger: { type: 'events', filters: [{ events: ['channel.message_posted'] }] },
    enabled: true,
    listed: false,
    color: 'orange',
    createdDays: 14,
    runs: [{ days: 0, hours: -2 }, { days: -1, hours: -3 }, { days: -1, hours: -7 }, { days: -2, hours: -5, ok: false }],
  },
  {
    key: 'meetings',
    name: { de: 'Kundentermine vorbereiten', en: 'Customer meeting prep' },
    description: { de: 'Werktags um 8:00: Briefing zu jedem Kundentermin des Tages.', en: 'Weekdays at 8:00: a briefing for each customer meeting of the day.' },
    prompt: { de: 'Bereite mich auf meine heutigen Kundentermine vor: letzte Mails, offene Angebote und Notizen je Termin.', en: 'Prepare me for today’s customer meetings: latest email, open offers and notes per meeting.' },
    trigger: { type: 'cron', schedule: '0 0 8 * * 2-6', timezone: 'Europe/Vienna' },
    enabled: false,
    listed: false,
    color: 'teal',
    createdDays: 9,
    runs: [],
  },
];

export function routineId(ctx: Pick<DemoSeedContext, 'ids'>, key: string): string {
  return ctx.ids.uuid(`ai:routine:${key}`);
}

export function seedRoutines(world: DemoWorld, ctx: DemoSeedContext): void {
  const owner = ctx.people[0]!;
  const routines: Record<string, RoutineRow> = {};
  const runs: Record<string, RoutineRunRow> = {};
  for (const seed of ROUTINES) {
    const id = routineId(ctx, seed.key);
    const created = ctx.at({ days: -seed.createdDays });
    routines[id] = {
      id,
      owner: owner.userId,
      name: ctx.text(seed.name),
      description: ctx.text(seed.description),
      enabled: seed.enabled,
      kind: 'Agent',
      task: {
        prompt: ctx.text(seed.prompt),
        user_prompt: ctx.text(seed.prompt),
        model: 'claude-sonnet-4-6',
      },
      trigger: seed.trigger,
      run_visibility: seed.listed ? 'listed' : 'unlisted',
      configuration_revision: 2,
      created_at: created,
      updated_at: ctx.at({ days: -Math.min(seed.createdDays, 2) }),
      appearance: { color: seed.color },
    } as RoutineRow;
    for (const [index, run] of seed.runs.entries()) {
      const start = ctx.at({ days: run.days, hours: run.hours ?? 0 });
      const end = new Date(Date.parse(start) + (45 + index * 7) * 1000).toISOString();
      const runId = ctx.ids.uuid(`ai:routine-run:${seed.key}:${index}`);
      runs[runId] = {
        id: runId,
        action_id: id,
        start_time: start,
        end_time: end,
        created_at: start,
        is_success: run.ok !== false,
        result: run.ok === false ? { error: ctx.text({ de: 'Zeitüberschreitung beim Lesen des Postfachs', en: 'Timed out reading the mailbox' }) } : {},
        resource_id: run.session ? sessionId(ctx, run.session) : null,
      };
    }
  }
  world.tables[TABLES.routines] = routines;
  world.tables[TABLES.routineRuns] = runs;

  const ideas: Record<string, RoutineIdeaRow> = {};
  const idea = (key: string, row: Omit<RoutineIdeaRow, 'id'>) => {
    const id = ctx.ids.uuid(`ai:routine-idea:${key}`);
    ideas[id] = { id, ...row };
    return id;
  };
  idea('follow-up', {
    kind: 'routine',
    routine: {
      name: ctx.text({ de: 'Angebote nach 5 Tagen nachfassen', en: 'Follow up on offers after 5 days' }),
      enabled: false,
      kind: 'Agent',
      run_visibility: 'unlisted',
      task: {
        prompt: ctx.text({ de: 'Finde Angebote ohne Antwort seit 5 Tagen und entwirf freundliche Nachfass-Mails in der Sie-Form.', en: 'Find offers without a reply for 5 days and draft friendly, formal follow-up emails.' }),
        user_prompt: ctx.text({ de: 'Angebote nach 5 Tagen nachfassen', en: 'Follow up on offers after 5 days' }),
      },
      trigger: { type: 'cron', schedule: '0 0 9 * * 2-6', timezone: 'Europe/Vienna' },
    },
    from: 'for_you',
    onByDefault: false,
    reason: ctx.text({ de: 'Sie haben Donautal und Feldkirch jeweils erst nach über einer Woche nachgefasst.', en: 'You followed up with Donautal and Feldkirch only after more than a week.' }),
    surfaces: ['email', 'crm'],
  });
  idea('standup', {
    kind: 'routine',
    routine: {
      name: ctx.text({ de: 'Jour-fixe-Agenda vorbereiten', en: 'Prepare the weekly meeting agenda' }),
      enabled: false,
      kind: 'Agent',
      run_visibility: 'unlisted',
      task: {
        prompt: ctx.text({ de: 'Sammle bis Montag 9:00 die offenen Punkte aus #allgemein, den Aufgaben und dem letzten Protokoll und erstelle die Agenda für den Jour fixe.', en: 'By Monday 9:00, collect open items from #allgemein, tasks and the last minutes and create the agenda for the weekly meeting.' }),
        user_prompt: ctx.text({ de: 'Jour-fixe-Agenda vorbereiten', en: 'Prepare the weekly meeting agenda' }),
      },
      trigger: { type: 'cron', schedule: '0 0 9 * * MON', timezone: 'Europe/Vienna' },
    },
    from: 'for_you',
    onByDefault: false,
    reason: ctx.text({ de: 'Der Jour fixe findet jeden Montag um 9:30 statt.', en: 'The weekly meeting is every Monday at 9:30.' }),
    surfaces: ['calendar', 'chat'],
  });
  idea('meeting-prep', {
    kind: 'catalog',
    key: 'meeting-prep',
    knobs: {},
    from: 'macro',
    onByDefault: false,
    reason: ctx.text({ de: 'Sie haben diese Woche fünf Kundentermine.', en: 'You have five customer meetings this week.' }),
    surfaces: ['calendar', 'crm'],
  });
  world.tables[TABLES.routineIdeas] = ideas;

  seedSuggestions(world, ctx);
  seedConnections(world, ctx);
}

/** When the last mail of a thread was sent; the mail is seeded before the feed. */
function lastMailAt(world: DemoWorld, threadId: string): string | undefined {
  // The world is untyped JSON; these rows are the mail seed's.
  const messages = Object.values(world.tables[EMAIL_TABLES.messages] ?? {}) as EmailMessageRow[];
  return messages
    .filter((message) => message.threadId === threadId && !message.isDraft)
    .flatMap((message) => message.internalDateTs ?? [])
    .sort()
    .at(-1);
}

function seedSuggestions(world: DemoWorld, ctx: DemoSeedContext): void {
  const rows: Record<string, SuggestionRow> = {};
  const donautalTopic = { key: 'customer:donautal', name: ctx.text({ de: 'Donautal – Angebot', en: 'Donautal – offer' }) };
  const feldkirchTopic = { key: 'customer:feldkirch', name: ctx.text({ de: 'Ausschreibung Stadtwerke Feldkirch', en: 'Stadtwerke Feldkirch tender' }) };
  const add = (key: string, row: Omit<SuggestionRow, 'id' | 'dedupKey' | 'createdAt' | 'updatedAt' | 'stateChangedAt' | 'state' | 'isNew' | 'about'> & {
    about?: SuggestionRow['about'];
    at?: { days?: number; hours?: number };
    state?: string;
    isNew?: boolean;
  }) => {
    const id = ctx.ids.uuid(`ai:suggestion:${key}`);
    const at = ctx.at(row.at ?? { hours: -5 });
    const { at: _at, ...rest } = row;
    rows[id] = {
      ...rest,
      id,
      dedupKey: key,
      about: row.about ?? [],
      state: row.state ?? (row.status === 'done' ? 'done' : 'proposed'),
      isNew: row.isNew ?? false,
      createdAt: at,
      updatedAt: at,
      stateChangedAt: at,
    };
  };

  add('reply-donautal', {
    kind: 'entity',
    action: 'reply',
    from: 'Markus Ebner',
    waitingSince: ctx.at({ days: -2, hours: -3 }),
    draftPreview: ctx.text({ de: 'Sehr geehrter Herr Ebner, vielen Dank für Ihre Rückfrage zu den Staffelpreisen …', en: 'Dear Mr Ebner, thank you for your question about volume pricing …' }),
    title: ctx.text({ de: 'Markus Ebner antworten', en: 'Reply to Markus Ebner' }),
    summary: ctx.text({ de: 'Fragt nach Staffelpreisen für 120 Lizenzen des Flottenmoduls – wartet seit zwei Tagen.', en: 'Asks about volume pricing for 120 fleet module licences – waiting for two days.' }),
    importance: 94,
    categories: ['important', 'make_money'],
    status: 'open',
    about: [{ entityType: 'email_thread', ref: { kinds: ['email'], names: [['donautal'], ['staffel'], ['flottenmodul'], ['ebner']] } }],
    topic: donautalTopic,
    isNew: true,
  });
  add('review-donautal-offer', {
    kind: 'entity',
    action: 'review',
    title: ctx.text({ de: 'Angebot Donautal vor dem Versand prüfen', en: 'Review the Donautal offer before sending' }),
    summary: ctx.text({ de: 'Sophie hat die Staffelpreise eingearbeitet; die Freigabe der Geschäftsführung fehlt.', en: 'Sophie added the volume pricing; management approval is missing.' }),
    importance: 88,
    categories: ['important', 'make_money'],
    status: 'open',
    about: [{ entityType: 'document', ref: { kinds: ['document'], names: [['angebot', 'donautal'], ['offer', 'donautal'], ['donautal']] } }],
    topic: donautalTopic,
  });
  add('prep-feldkirch', {
    kind: 'prompt',
    runMode: 'composer',
    prompt: ctx.text({ de: 'Bereite mich auf das Gespräch mit den Stadtwerken Feldkirch vor: Stand der Ausschreibung, offene Fragen, Ansprechpartner.', en: 'Prepare me for the call with Stadtwerke Feldkirch: tender status, open questions, contacts.' }),
    title: ctx.text({ de: 'Gespräch mit Stadtwerke Feldkirch vorbereiten', en: 'Prepare the Stadtwerke Feldkirch call' }),
    summary: ctx.text({ de: 'Termin morgen um 10:00 mit Martin Fink; die Ausschreibungsfrist endet Freitag.', en: 'Meeting tomorrow at 10:00 with Martin Fink; the tender deadline is Friday.' }),
    importance: 84,
    categories: ['important', 'make_money'],
    status: 'open',
    about: [{ entityType: 'crm_company', ref: { kinds: ['company'], names: [['feldkirch']] } }],
    topic: feldkirchTopic,
  });
  add('reference-kaltenbach', {
    kind: 'prompt',
    runMode: 'background',
    prompt: ctx.text({ de: 'Bitte Georg Kaltenbach per Mail um ein kurzes Referenzschreiben für die Ausschreibung der Stadtwerke Feldkirch.', en: 'Email Georg Kaltenbach asking for a short reference letter for the Stadtwerke Feldkirch tender.' }),
    sends: ctx.text({ de: 'Sendet eine E-Mail an Georg Kaltenbach', en: 'Sends an email to Georg Kaltenbach' }),
    title: ctx.text({ de: 'Referenz von Brauerei Kaltenbach anfordern', en: 'Request a reference from Brauerei Kaltenbach' }),
    summary: ctx.text({ de: 'Die Ausschreibung verlangt zwei Referenzen aus der Versorgungs- oder Lebensmittelbranche.', en: 'The tender requires two references from utilities or the food industry.' }),
    importance: 76,
    categories: ['make_money'],
    status: 'open',
    topic: feldkirchTopic,
    isNew: true,
  });
  add('weekly-to-sales', {
    kind: 'prompt',
    runMode: 'background',
    prompt: ctx.text({ de: 'Fasse die Kundentermine dieser Woche zusammen und poste die Übersicht in #vertrieb.', en: 'Summarize this week’s customer meetings and post the overview in #vertrieb.' }),
    sends: ctx.text({ de: 'Postet eine Zusammenfassung in #vertrieb', en: 'Posts a summary in #vertrieb' }),
    title: ctx.text({ de: 'Kundentermine der Woche in #vertrieb teilen', en: 'Share this week’s customer meetings in #vertrieb' }),
    summary: ctx.text({ de: 'Fünf Termine mit Donautal, Feldkirch, Hofmann, Nordlicht und Bergwerk.', en: 'Five meetings with Donautal, Feldkirch, Hofmann, Nordlicht and Bergwerk.' }),
    importance: 66,
    categories: ['revisit'],
    status: 'open',
  });
  add('follow-up-kaltenbach', {
    kind: 'entity',
    action: 'follow_up',
    from: 'Georg Kaltenbach',
    waitingSince: ctx.at({ days: -6 }),
    title: ctx.text({ de: 'Verlängerung mit Brauerei Kaltenbach nachfassen', en: 'Follow up on the Brauerei Kaltenbach renewal' }),
    summary: ctx.text({ de: 'Die Rechnung für 2027 ist raus, die Bestätigung der Verlängerung fehlt noch.', en: 'The 2027 invoice is out; the renewal confirmation is still missing.' }),
    importance: 62,
    categories: ['make_money', 'revisit'],
    status: 'open',
    about: [{ entityType: 'email_thread', ref: { kinds: ['email'], names: [['kaltenbach'], ['brauerei']] } }],
  });
  add('release-notes', {
    kind: 'entity',
    action: 'review',
    title: ctx.text({ de: 'Release Notes freigeben', en: 'Approve the release notes' }),
    summary: ctx.text({ de: 'Lukas bittet um Freigabe vor dem Versand an die Kunden.', en: 'Lukas asks for approval before they go to customers.' }),
    importance: 58,
    categories: ['important'],
    status: 'open',
    about: [{ entityType: 'document', ref: { kinds: ['document'], names: [['release', 'notes'], ['release']] } }],
  });
  add('routine-follow-up', {
    kind: 'routine',
    routineSuggestionId: ctx.ids.uuid('ai:routine-idea:follow-up'),
    routine: {
      sentence: ctx.locale === 'de'
        ? [{ text: 'Werktags ', picked: false }, { text: 'Angebote ohne Antwort seit 5 Tagen', picked: true }, { text: ' finden und ', picked: false }, { text: 'Nachfass-Mails entwerfen', picked: true }]
        : [{ text: 'On weekdays, find ', picked: false }, { text: 'offers without a reply for 5 days', picked: true }, { text: ' and ', picked: false }, { text: 'draft follow-up emails', picked: true }],
      when: ctx.text({ de: 'Werktags um 9:00', en: 'Weekdays at 9:00 AM' }),
    },
    title: ctx.text({ de: 'Angebote automatisch nachfassen', en: 'Follow up on offers automatically' }),
    summary: ctx.text({ de: 'Sie fassen Angebote oft erst nach über einer Woche nach.', en: 'You often follow up on offers only after more than a week.' }),
    importance: 54,
    categories: ['make_money'],
    status: 'open',
  });
  add('invoices-moser', {
    kind: 'prompt',
    runMode: 'background',
    prompt: ctx.text({ de: 'Sende alle Eingangsrechnungen vom November gesammelt an Moser Steuerberatung.', en: 'Send all incoming November invoices to Moser Steuerberatung in one email.' }),
    sends: ctx.text({ de: 'Sendet eine E-Mail an Christine Moser', en: 'Sends an email to Christine Moser' }),
    title: ctx.text({ de: 'November-Belege an die Steuerberatung', en: 'November receipts to the tax advisor' }),
    summary: ctx.text({ de: 'Für den Jahresabschluss 2026 fehlen noch 14 Belege.', en: '14 receipts are still missing for the 2026 year-end closing.' }),
    importance: 64,
    categories: ['save_money'],
    status: 'failed',
    state: 'accepted',
    run: {
      sessionId: ctx.ids.uuid('ai:session:suggestion-invoices'),
      startedAt: ctx.at({ hours: -20 }),
      state: 'failed',
      stateChangedAt: ctx.at({ hours: -20 }),
      report: ctx.text({ de: 'Kein Zugriff auf das Postfach buchhaltung@alpenblick.example – bitte Freigabe erteilen.', en: 'No access to the buchhaltung@alpenblick.example mailbox – please grant access.' }),
    },
  });
  add('done-weekly', {
    kind: 'prompt',
    runMode: 'background',
    prompt: ctx.text({ de: 'Erstelle den Wochenbericht Vertrieb.', en: 'Create the weekly sales report.' }),
    title: ctx.text({ de: 'Wochenbericht Vertrieb erstellt', en: 'Weekly sales report created' }),
    summary: ctx.text({ de: 'Pipeline, neue Leads und offene Angebote für das Team zusammengefasst.', en: 'Pipeline, new leads and open offers summarised for the team.' }),
    importance: 40,
    categories: ['revisit'],
    status: 'done',
    at: { hours: -9 },
    result: { entityType: 'agent_session', entityId: ctx.ids.uuid(ROUTINE_RUN_SESSIONS.weekly) },
    run: {
      sessionId: ctx.ids.uuid(ROUTINE_RUN_SESSIONS.weekly),
      startedAt: ctx.at({ hours: -9 }),
      state: 'finished',
      stateChangedAt: ctx.at({ hours: -9 }),
      report: ctx.text({ de: 'Wochenbericht erstellt und in #vertrieb geteilt.', en: 'Weekly report created and shared in #vertrieb.' }),
    },
  });
  add('done-inbox', {
    kind: 'prompt',
    runMode: 'background',
    prompt: ctx.text({ de: 'Fasse meinen Posteingang zusammen.', en: 'Summarize my inbox.' }),
    title: ctx.text({ de: 'Posteingang zusammengefasst', en: 'Inbox summarized' }),
    summary: ctx.text({ de: 'Drei Mails brauchen heute eine Antwort.', en: 'Three emails need a reply today.' }),
    importance: 35,
    categories: ['revisit'],
    status: 'done',
    at: { hours: -4 },
    result: { entityType: 'agent_session', entityId: ctx.ids.uuid(ROUTINE_RUN_SESSIONS.inbox) },
    run: {
      sessionId: ctx.ids.uuid(ROUTINE_RUN_SESSIONS.inbox),
      startedAt: ctx.at({ hours: -4 }),
      state: 'finished',
      stateChangedAt: ctx.at({ hours: -4 }),
      report: ctx.text({ de: 'Zusammenfassung erstellt: Donautal, Stadtwerke Feldkirch und Brauerei Kaltenbach warten auf Antwort.', en: 'Summary created: Donautal, Stadtwerke Feldkirch and Brauerei Kaltenbach are waiting for a reply.' }),
    },
  });
  // Added by a regeneration.
  add('reserve-messe', {
    kind: 'prompt',
    runMode: 'composer',
    prompt: ctx.text({ de: 'Erstelle eine Checkliste für den Messestand in Hannover mit Verantwortlichen und Terminen.', en: 'Create a checklist for the Hanover trade fair booth with owners and dates.' }),
    title: ctx.text({ de: 'Messeplanung Hannover abstimmen', en: 'Coordinate the Hanover trade fair plan' }),
    summary: ctx.text({ de: 'Aufbau in drei Wochen; Standpersonal und Prospekte sind noch offen.', en: 'Setup in three weeks; booth staff and brochures are still open.' }),
    importance: 57,
    categories: ['revisit'],
    status: 'open',
    reserve: true,
  });
  add('reserve-nordlicht', {
    kind: 'prompt',
    runMode: 'composer',
    prompt: ctx.text({ de: 'Entwirf eine Mail an Jan Petersen von Nordlicht Energie mit einem Terminvorschlag für eine Produktdemo.', en: 'Draft an email to Jan Petersen at Nordlicht Energie proposing a product demo.' }),
    title: ctx.text({ de: 'Messe-Kontakt Nordlicht Energie anschreiben', en: 'Reach out to the Nordlicht Energie lead' }),
    summary: ctx.text({ de: 'Kontakt von der Messe, Potenzial rund 30.000 € pro Jahr.', en: 'Trade fair contact, potential of about €30,000 per year.' }),
    importance: 61,
    categories: ['make_money'],
    status: 'open',
    reserve: true,
  });
  const day = kiraDay(ctx.pack);
  for (const key of day?.omittedSuggestions ?? []) {
    delete rows[ctx.ids.uuid(`ai:suggestion:${key}`)];
  }
  for (const entry of day?.suggestions ?? []) {
    add(entry.key, {
      kind: 'entity',
      action: entry.action,
      from: entry.from,
      waitingSince: lastMailAt(world, ctx.ids.uuid(`email-thread:${entry.mail}`)),
      title: ctx.text(entry.title),
      summary: ctx.text(entry.summary),
      importance: entry.importance,
      categories: ['important'],
      status: 'open',
      about: [{ entityType: 'email_thread', ref: { kinds: ['email'], names: entry.thread } }],
      isNew: entry.action === 'reply',
    });
  }
  world.tables[TABLES.suggestions] = rows;
  const topics: TopicDef[] = [
    { ...donautalTopic, reason: { text: ctx.text({ de: 'Das Angebot gilt nur bis 15.12.', en: 'The offer is only valid until 15 Dec.' }) } },
    { ...feldkirchTopic, reason: { text: ctx.text({ de: 'Abgabefrist der Ausschreibung ist Freitag.', en: 'The tender deadline is Friday.' }) } },
  ];
  world.kv['ai:suggestion-topics'] = topics;
}

function seedConnections(world: DemoWorld, ctx: DemoSeedContext): void {
  const statuses: Record<string, ConnectorRow['status']> = {
    notion: 'connected',
    linear: 'connected',
    google_drive: 'connected',
    personio: 'connected',
    datev: 'disabled',
    slack: 'needsReauth',
    hubspot: 'notConnected',
    github: 'notConnected',
  };
  const connectors: Record<string, ConnectorRow> = {};
  for (const app of CATALOG) {
    const value = statuses[app.slug];
    if (!value) continue;
    const row = appConnector(app, value);
    connectors[row.key] = { ...row, connectedAt: value === 'connected' ? ctx.at({ days: -20 }) : null };
  }
  const serverId = ctx.ids.uuid('ai:connector:wissen');
  connectors[`server/${serverId}`] = {
    id: `server/${serverId}`,
    key: `server/${serverId}`,
    name: ctx.text({ de: 'Alpenblick Wissensdatenbank', en: 'Alpenblick knowledge base' }),
    target: { type: 'server', url: 'https://mcp.alpenblick.example/wissen' },
    status: 'connected',
    connectable: true,
    mcp: true,
    api: false,
    importAvailable: false,
    connectedAt: ctx.at({ days: -12 }),
  };
  world.tables[TABLES.connectors] = connectors;

  const lena = ctx.people[0]!;
  const max = ctx.person('max') ?? lena;
  const harnesses: Record<string, HarnessRow> = {};
  const harness = (key: string, row: Omit<HarnessRow, 'id' | 'kind' | 'allow_permission_bypass'>) => {
    const id = ctx.ids.uuid(`ai:harness:${key}`);
    harnesses[id] = { id, kind: 'macrod', allow_permission_bypass: false, ...row };
  };
  harness('macbook', {
    name: ctx.text({ de: 'Lenas MacBook Pro', en: 'Lena’s MacBook Pro' }),
    owner: { type: 'user', user_id: lena.userId },
    access: 'owner',
    shared_team_ids: [],
    created_by: lena.userId,
    created_at: ctx.at({ days: -45 }),
    updated_at: ctx.at({ days: -1 }),
    connected: false,
    last_connected_at: ctx.at({ hours: -19 }),
  });
  harness('buildserver', {
    name: ctx.text({ de: 'Build-Server Wien', en: 'Vienna build server' }),
    owner: { type: 'user', user_id: max.userId },
    access: 'user',
    shared_team_ids: [],
    created_by: max.userId,
    created_at: ctx.at({ days: -80 }),
    updated_at: ctx.at({ hours: -1 }),
    connected: true,
    last_connected_at: ctx.at({ minutes: -2 }),
  });
  world.tables[TABLES.harnesses] = harnesses;
}

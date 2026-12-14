/**
 * The inputs of the group B–E routes, as the spec allows them: one zod
 * schema per route. Unknown keys are stripped (zod objects drop them), so
 * only these fields reach an external system; limits follow the spec.
 * The ports take the parsed types.
 */
import { z } from 'zod';
import { STANDARD_GRUPPEN } from '../identity/rights';

const ID = z.string().trim().min(1).max(200);

/** A text the route trims; `max` is what the spec says is used. */
const usedText = (max: number) =>
  z
    .string()
    .catch('')
    .transform((text) => text.trim().slice(0, max));

// ---------- (B) brain ----------

export const BRAIN_TOOL_CALL = z.discriminatedUnion('tool', [
  z.object({ tool: z.literal('start') }),
  z.object({ tool: z.literal('ls'), pfad: z.string().max(500).optional() }),
  z.object({ tool: z.literal('lesen'), pfad: z.string().min(1).max(500) }),
  z.object({
    tool: z.literal('grep'),
    muster: z.string().min(1).max(200),
    bereich: z.string().max(100).optional(),
  }),
  z.object({
    tool: z.literal('suche'),
    frage: z.string().min(1).max(1000),
    k: z.number().int().min(1).max(20).optional(),
    abteilung: z.string().max(100).optional(),
    projekt: z.string().max(100).optional(),
  }),
  z.object({
    tool: z.literal('vorschlagen'),
    bereich: z.string().min(1).max(100),
    projekte: z.array(z.string().max(100)).max(10).optional(),
    pfad: z.string().max(500).optional(),
    titel: z.string().trim().min(1).max(200),
    inhalt: z.string().trim().min(1).max(10_000),
    begruendung: z.string().max(1000).optional(),
    quelle: z.enum(['chat', 'dashboard']).optional(),
  }),
]);
export type BrainToolCall = z.infer<typeof BRAIN_TOOL_CALL>;
export const BRAIN_TOOLS: readonly string[] = BRAIN_TOOL_CALL.options.map(
  (option) => option.shape.tool.value
);

export const PROPOSAL_DECISION = z.object({
  id: ID,
  aktion: z.enum(['uebernehmen', 'ablehnen', 'rueckfrage', 'zuruecknehmen']),
  notiz: z.string().max(1000).optional(),
  projekte: z.array(z.string().max(100)).max(10).optional(),
});
export type ProposalDecision = z.infer<typeof PROPOSAL_DECISION>;

/** The brain-backed dashboard tools and their arguments. */
export const BRAIN_DASHBOARD_CALL = z.discriminatedUnion('name', [
  z.object({
    name: z.literal('brain_suche'),
    frage: z.string().min(1).max(1000),
    abteilung: z.string().max(100).optional(),
    projekt: z.string().max(100).optional(),
  }),
  z.object({ name: z.literal('freigaben_offen') }),
  z.object({ name: z.literal('wissen_neu') }),
]);
export type BrainDashboardCall = z.infer<typeof BRAIN_DASHBOARD_CALL>;

export const QUESTION = z.object({ text: usedText(4000) });

// ---------- (C) SyncLogin ----------

const GRUPPEN_IDS = STANDARD_GRUPPEN.map((g) => g.id);
const RECHTE = [...new Set(STANDARD_GRUPPEN.flatMap((g) => g.rechte))];

export const RIGHTS_STATE = z.object({
  gruppen: z
    .array(
      z.object({
        id: z.string().refine((id) => GRUPPEN_IDS.includes(id)),
        rechte: z.array(z.string().refine((r) => RECHTE.some((x) => x === r))),
      })
    )
    .max(GRUPPEN_IDS.length),
  personen: z.record(
    ID,
    z.object({
      rechtegruppen: z.array(z.string().max(100)).max(20),
      bereiche: z.array(z.string().max(100)).max(100),
    })
  ),
  freigeber: z.record(z.string().max(100), z.array(ID).max(100)).default({}),
  vierAugen: z.array(z.string().max(100)).max(100).default([]),
});
export type RightsStateInput = z.infer<typeof RIGHTS_STATE>;

// ---------- (D) Paperclip ----------

export const ISLAND_ACTION = z.discriminatedUnion('aktion', [
  z.object({
    aktion: z.literal('delegieren'),
    ziel: ID,
    text: usedText(300),
  }),
  z.object({ aktion: z.enum(['freigeben', 'ablehnen']), sitzung: ID }),
  z.object({ aktion: z.literal('anfrage-erledigt'), id: ID }),
]);
export type IslandAction = z.infer<typeof ISLAND_ACTION>;

export const DELEGATION = z.object({ agentId: ID, text: usedText(300) });
export type Delegation = z.infer<typeof DELEGATION>;

export const ROOM_POST = z.object({
  id: z.string().trim().min(1).max(199),
  text: z.string().max(4000),
});
export type RoomPost = z.infer<typeof ROOM_POST>;

const TRIGGER = z.enum(['auf-zuruf', 'taeglich', 'bei-eingang']);

export const WORKSHOP_COMMAND = z.discriminatedUnion('tun', [
  z.object({
    tun: z.literal('speichern'),
    id: ID.optional(),
    art: z.enum(['agent', 'skill']),
    name: z.string().trim().min(3).max(60),
    auftrag: z.string().trim().min(15).max(2000),
    ausloeser: TRIGGER,
    werkzeuge: z.array(z.string().max(60)).max(8),
    budgetEuro: z
      .number()
      .default(20)
      .transform((euro) => Math.max(5, Math.min(200, Math.round(euro)))),
  }),
  z.object({
    tun: z.literal('probelauf'),
    id: ID,
    eingabe: z.string().max(600),
  }),
  z.object({
    tun: z.enum(['einreichen', 'zurueckholen', 'loeschen']),
    id: ID,
  }),
  z.object({
    tun: z.literal('zurueckgeben'),
    id: ID,
    notiz: z.string().trim().min(1).max(500),
  }),
  z.object({
    tun: z.literal('abnehmen'),
    id: ID,
    notiz: z.string().max(500),
    wie: z.string().max(40),
  }),
]);
export type WorkshopCommand = z.infer<typeof WORKSHOP_COMMAND>;

export const CEO_MESSAGE = z.object({ text: usedText(4000) });
export type CeoMessage = z.infer<typeof CEO_MESSAGE>;

export const AGENT_UPDATE = z.object({
  id: ID,
  pause: z.boolean().optional(),
  budgetEuro: z.number().min(0).max(100_000).optional(),
});
export type AgentUpdate = z.infer<typeof AGENT_UPDATE>;

export const APPROVAL_DECISION = z.object({
  id: ID,
  aktion: z.enum(['approve', 'reject', 'request-revision']),
  notiz: z.string().max(500).optional(),
  bestaetigt: z.enum(['Hardware-Key', 'Demo ohne Key']).optional(),
});
export type ApprovalDecision = z.infer<typeof APPROVAL_DECISION>;

const AGENT_ROLE = z.enum([
  'ceo',
  'cto',
  'cmo',
  'cfo',
  'security',
  'engineer',
  'designer',
  'pm',
  'qa',
  'devops',
  'researcher',
  'general',
]);
const NAME = z.string().trim().max(120);
const EURO = z.number().min(0).max(1_000_000);

export const SETUP_PLAN = z.object({
  firma: z.object({
    name: NAME.min(1),
    beschreibung: z.string().max(4000),
    groesse: z.union([z.literal(50), z.literal(100)]),
    budgetMonatEuro: EURO,
  }),
  teams: z
    .array(
      z.object({
        name: NAME,
        personen: z.number().int().min(0).max(10_000),
        kontingentEuro: EURO,
      })
    )
    .max(50),
  ziele: z.array(z.string().max(300)).max(20),
  ceo: z.object({
    name: NAME.min(1),
    auftrag: z.string().max(4000),
    budgetEuro: EURO,
  }),
  agenten: z
    .array(
      z.object({
        vorlage: z.string().max(60),
        name: NAME,
        rolle: AGENT_ROLE,
        titel: NAME,
        icon: z.string().max(60),
        aufgaben: z.string().max(2000),
        budgetEuro: EURO,
        team: NAME,
      })
    )
    .max(50),
  konnektoren: z.array(z.string().max(60)).max(50),
  freigabe: z.object({
    neueAgentenBrauchenFreigabe: z.boolean(),
    rabattGrenzeProzent: z.number().min(0).max(100),
    freigeber: z.array(ID).max(50),
    hardwareKey: z.boolean(),
  }),
});
export type SetupPlan = z.infer<typeof SETUP_PLAN>;

// ---------- (E) sandbox control ----------

export const SANDBOX_COMMAND = z.object({
  id: ID,
  tun: z.enum([
    'pausieren',
    'fortsetzen',
    'uebernehmen',
    'zurueckgeben',
    'freigeben',
    'ablehnen',
  ]),
});
export type SandboxCommand = z.infer<typeof SANDBOX_COMMAND>;

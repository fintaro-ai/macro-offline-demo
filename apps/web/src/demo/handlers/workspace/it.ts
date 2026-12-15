/**
 * The IT's own area (level 2) of the workspace shell: overview, the chat
 * with the CEO agent, the digital team, approvals, rights, the server order
 * and the setup. Every route answers 403 to anyone who is not the IT, like
 * the original's `/api/it/*` routes; the `page/<id>` reads return what the
 * original's server pages read directly.
 */
import { status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { BEREICHE } from './lib/brain';
import { demoFirma } from './lib/demo-befuellen';
import { euroCent } from './lib/format';
import { newId } from './lib/id';
import { bestellen, bestellung, weiter } from './lib/it/bestellung';
import { DATENSTUFEN, kalkulieren, PREISE } from './lib/it/preise';
import {
  agentMeta,
  type EinrichtungsPlan,
  type PcAgent,
  type PcApproval,
  paperclip,
} from './lib/paperclip';
import { PERSONAS, type Persona, personaById } from './lib/personas';
import { rechteSpeichern, rechteStand } from './lib/rechte';
import { DATENBEREICHE, type RechteStand } from './lib/rechte-typen';
import { apiMitRolle } from './lib/session';
import { readJson, updateJson } from './lib/store';
import {
  KONNEKTOREN,
  VORLAGEN,
  vorlagenFuer,
  ZIEL_VORSCHLAEGE,
} from './lib/vorlagen';

type CeoNachricht = {
  id: string;
  von: 'mensch' | 'ceo';
  text: string;
  zeit: string;
  aktionen?: { typ: string; text: string }[];
};

const ceoKey = (cid: string) => `ceo-chat-${cid}`;

/** The IT person, or the 403/401 the route answers instead. */
function nurIt(): Persona | Response {
  return apiMitRolle('it-admin');
}

function overview() {
  const p = nurIt();
  if (p instanceof Response) return p;
  const pc = paperclip();
  const firma = pc.firma();
  const leer = {
    firma: null,
    person: { vorname: p.vorname },
    modus: pc.modus,
    dashboard: null,
    agenten: [],
    freigaben: [],
    aufgaben: [],
    aktivitaet: [],
    ziele: [],
    bestellung: bestellung(),
  };
  if (!firma) return leer;
  return {
    ...leer,
    firma,
    dashboard: pc.dashboard(firma.id),
    agenten: pc.agenten(firma.id),
    freigaben: pc.freigaben(firma.id),
    aufgaben: pc.aufgaben(firma.id),
    aktivitaet: pc.aktivitaet(firma.id),
    ziele: pc.ziele(firma.id),
  };
}

function ceoPage() {
  const p = nurIt();
  if (p instanceof Response) return p;
  const pc = paperclip();
  const firma = pc.firma();
  const ceo = firma
    ? pc.agenten(firma.id).find((a) => a.role === 'ceo')
    : undefined;
  return { firma, ceoName: ceo?.name ?? null, ich: p.name, farbe: p.farbe };
}

function teamPage() {
  const p = nurIt();
  if (p instanceof Response) return p;
  const pc = paperclip();
  const firma = pc.firma();
  if (!firma)
    return { firma: null, agenten: [], offen: {}, ziele: [], freigeber: [] };
  const agenten = pc.agenten(firma.id);
  const aufgaben = pc.aufgaben(firma.id);
  const offen = Object.fromEntries(
    agenten.map((a) => [
      a.id,
      aufgaben.filter((t) => t.assigneeAgentId === a.id && t.status !== 'done')
        .length,
    ])
  );
  // A team set up before the approvers were kept: the setup's default, the IT
  const ids =
    pc.freigeber() ??
    PERSONAS.filter((x) => x.rolle === 'it-admin').map((x) => x.id);
  const freigeber = ids.flatMap((id) => {
    const person = personaById(id);
    return person ? [{ id, name: person.name, farbe: person.farbe }] : [];
  });
  return { firma, agenten, offen, ziele: pc.ziele(firma.id), freigeber };
}

function approvalsPage() {
  const p = nurIt();
  if (p instanceof Response) return p;
  const pc = paperclip();
  const firma = pc.firma();
  if (!firma) return { firma: null, freigaben: [], agenten: [] };
  return {
    firma,
    freigaben: pc.freigaben(firma.id),
    agenten: pc.agenten(firma.id).map((a) => ({ id: a.id, name: a.name })),
  };
}

function rightsPage() {
  const p = nurIt();
  if (p instanceof Response) return p;
  return {
    stand: rechteStand(),
    ich: p.id,
    personen: PERSONAS.map((x) => ({
      id: x.id,
      name: x.name,
      titel: x.titel,
      rolle: x.rolle,
    })),
    brainBereiche: Object.entries(BEREICHE).map(([id, b]) => ({
      id,
      titel: b.titel,
      standard: b.freigeber,
    })),
    datenbereiche: DATENBEREICHE,
  };
}

function setupPage() {
  const p = nurIt();
  if (p instanceof Response) return p;
  const pc = paperclip();
  return {
    vorhanden: pc.firma()?.name ?? null,
    vorschlag: demoFirma(),
    ich: p.id,
    modus: pc.modus,
    freigeberListe: PERSONAS.filter((x) => x.rolle !== 'ausscheidend').map(
      (x) => ({ id: x.id, name: x.name, titel: x.titel })
    ),
    vorlagen: VORLAGEN.map(({ stichworte: _, ...v }) => v),
    konnektoren: KONNEKTOREN,
    zielVorschlaege: ZIEL_VORSCHLAEGE,
    datenstufen: DATENSTUFEN,
    datenStufeGb: PREISE.datenStufeGb,
    richtwerte: PREISE.platzhalter,
  };
}

function kalkulation(ctx: DemoCtx) {
  const p = nurIt();
  if (p instanceof Response) return p;
  const groesse = Number(ctx.query.get('groesse')) === 100 ? 100 : 50;
  const daten = Number(ctx.query.get('datenGb'));
  const datenGb = DATENSTUFEN.includes(daten) ? daten : DATENSTUFEN[0]!;
  const budget = Math.max(
    0,
    Math.min(100000, Number(ctx.query.get('budget')) || 0)
  );
  return kalkulieren(groesse, datenGb, budget);
}

/** A matching agent for a request, by the template it was made from. */
function passenderAgent(agenten: PcAgent[], text: string): PcAgent | undefined {
  const t = text.toLowerCase();
  const regeln: [RegExp, string][] = [
    [
      /angebot|kunde|vertrieb|pipeline|polarwerk|lead|offer|customer/,
      'vertrieb',
    ],
    [/ticket|anfrage|service|reklamation/, 'service'],
    [/rechnung|zahlung|buchhalt|offene posten|liquid/, 'buchhaltung'],
    [/projekt|nordlicht|meilenstein|status/, 'projekt'],
    [/wissen|brain|dublette|notiz/, 'wissen'],
    [/personal|onboarding|offboarding|urlaub/, 'hr'],
    [/einkauf|lieferant|bestell|purchas|supplier/, 'einkauf'],
  ];
  for (const [re, vorlage] of regeln) {
    if (!re.test(t)) continue;
    const a = agenten.find((x) => agentMeta(x).vorlage === vorlage);
    if (a) return a;
  }
  return undefined;
}

function ceoVerlauf() {
  const p = nurIt();
  if (p instanceof Response) return p;
  const firma = paperclip().firma();
  if (!firma) return [];
  return readJson<CeoNachricht[]>(ceoKey(firma.id), []);
}

type Geplant = {
  typ: 'aufgabe' | 'agent_anfragen';
  titel: string;
  agentName?: string;
  aufgabe?: string;
  budgetEuro?: number;
};

/** Whether the message asks for a purchasing agent the team does not have yet. */
function asksForPurchasing(text: string, team: PcAgent[]): boolean {
  return (
    /einkauf|purchas/.test(text) && !team.some((a) => /einkauf/i.test(a.name))
  );
}

/** A purchasing agent already waiting for approval is not requested twice. */
function purchasingPending(freigaben: PcApproval[]): boolean {
  return freigaben.some(
    (f) =>
      f.type === 'hire_agent' &&
      f.status === 'pending' &&
      /einkauf|purchas/i.test(String(f.payload.title ?? ''))
  );
}

/**
 * The CEO agent answers and acts: it hands tasks to agents or asks for a new
 * agent to be approved. Without a language model (always in the demo) it
 * follows simple, traceable rules, as the original does.
 */
async function ceoSenden(ctx: DemoCtx) {
  const p = nurIt();
  if (p instanceof Response) return p;
  const pc = paperclip();
  const firma = pc.firma();
  if (!firma) return status(400, { error: 'Noch nicht eingerichtet' });
  const { text } = await ctx.json<{ text: string }>();
  if (typeof text !== 'string' || !text.trim())
    return status(400, { error: 'Leere Nachricht' });
  const agenten = pc.agenten(firma.id);
  const freigaben = pc.freigaben(firma.id);
  const aufgaben = pc.aufgaben(firma.id);
  const dash = pc.dashboard(firma.id);
  const ceo = agenten.find((a) => a.role === 'ceo');
  const team = agenten.filter((a) => a.role !== 'ceo');

  let antwort = '';
  const geplant: Geplant[] = [];
  const t = text.toLowerCase();
  const wantsPurchasing = asksForPurchasing(t, team);
  if (wantsPurchasing && purchasingPending(freigaben)) {
    antwort =
      'Ein Einkaufs-Agent liegt Ihnen schon zur Freigabe vor – Sie finden ihn unter Freigaben. Sobald Sie freigeben, stelle ich ihn ein.';
  } else if (wantsPurchasing) {
    geplant.push({
      typ: 'agent_anfragen',
      titel: 'Neuer Agent: Einkaufs-Agent',
      aufgabe:
        'Lieferzeiten und Preise nachfragen, Bestellvorschläge erstellen.',
      budgetEuro: 40,
    });
    antwort =
      'Dafür haben wir noch niemanden. Ich habe einen Einkaufs-Agenten mit 40 € Monatsbudget zur Freigabe vorgelegt – sobald Sie freigeben, stelle ich ihn ein.';
  } else if (
    /wie läuft|status|lage|überblick|ueberblick|bericht|how is|going|overview|report/.test(
      t
    )
  ) {
    const inArbeit = aufgaben.filter((x) => x.status === 'in_progress');
    const offen = freigaben.filter((f) => f.status === 'pending').length;
    const warten =
      offen === 1 ? 'Eine Freigabe wartet' : `${offen} Freigaben warten`;
    const wichtig = inArbeit[0]
      ? ` – am wichtigsten gerade: „${inArbeit[0].title}“`
      : '';
    antwort = `Kurz zur Lage: ${dash.agents.running + dash.agents.active} von ${team.length + 1} Agenten sind aktiv, ${inArbeit.length} Aufgaben in Arbeit, ${dash.tasks.done} erledigt. Verbraucht sind ${euroCent(dash.costs.monthSpendCents)} von ${euroCent(dash.costs.monthBudgetCents)} (${dash.costs.monthUtilizationPercent} %). ${warten} auf Sie${wichtig}.`;
  } else if (text.trim().split(/\s+/).length < 3 && !passenderAgent(team, t)) {
    // Too short to hand out sensibly: ask rather than give the team nonsense.
    antwort =
      'Das verstehe ich noch nicht ganz. Was genau soll erledigt werden – und bis wann? Zum Beispiel: „Bereite das Angebot für Polarwerk bis Freitag vor.“';
  } else {
    const ziel = passenderAgent(team, t) ?? team[0];
    const titel = text
      .replace(
        /^(bitte\s+)?(kümmere?\s+dich(\s+bitte)?\s+(um|darum)|kümmern\s+sie\s+sich(\s+bitte)?\s+(um|darum)|kannst du( bitte)?|können sie( bitte)?|könnt ihr|erstelle( bitte)?|erstellen sie( bitte)?|mach( bitte)?|machen sie( bitte)?)\s*/i,
        ''
      )
      .replace(/^(das|die|den|der|ein|eine)\s+/i, '')
      .replace(/[.?!]+$/, '');
    geplant.push({
      typ: 'aufgabe',
      titel: titel.charAt(0).toUpperCase() + titel.slice(1),
      agentName: ziel?.name,
    });
    antwort = ziel
      ? `Erledige ich. Ich gebe das an den ${ziel.name} – er meldet sich, sobald es fertig ist oder er eine Freigabe braucht.`
      : 'Notiert.';
  }

  const ausgefuehrt: { typ: string; text: string }[] = [];
  for (const a of geplant.slice(0, 3)) {
    if (a.typ === 'aufgabe') {
      const ziel =
        agenten.find((x) => x.name === a.agentName) ??
        passenderAgent(team, a.titel) ??
        ceo;
      const i = pc.aufgabeAnlegen(firma.id, {
        title: a.titel,
        description: `Vom CEO-Agenten nach Gespräch mit ${p.name}`,
        assigneeAgentId: ziel?.id,
        priority: 'medium',
      });
      ausgefuehrt.push({
        typ: 'aufgabe',
        text: `${i.identifier ?? 'Aufgabe'} „${i.title}“ → ${ziel?.name ?? 'CEO'}`,
      });
    } else {
      pc.freigabeAnlegen(firma.id, {
        type: 'hire_agent',
        requestedByAgentId: ceo?.id,
        payload: {
          title: a.titel,
          summary: a.aufgabe,
          budgetEuro: a.budgetEuro ?? 40,
        },
      });
      ausgefuehrt.push({
        typ: 'freigabe',
        text: `${a.titel} zur Freigabe vorgelegt`,
      });
    }
  }

  const jetzt = ctx.now().toISOString();
  const neu: CeoNachricht[] = [
    { id: newId('m_'), von: 'mensch', text, zeit: jetzt },
    {
      id: newId('m_'),
      von: 'ceo',
      text: antwort,
      zeit: jetzt,
      aktionen: ausgefuehrt,
    },
  ];
  updateJson<CeoNachricht[]>(ceoKey(firma.id), [], (l) => [...l, ...neu]);
  return neu;
}

async function agentAendern(ctx: DemoCtx) {
  const p = nurIt();
  if (p instanceof Response) return p;
  const { id, pause, budgetEuro } = await ctx.json<{
    id: string;
    pause?: unknown;
    budgetEuro?: unknown;
  }>();
  const pc = paperclip();
  const firma = pc.firma();
  if (!firma || !pc.agenten(firma.id).some((a) => a.id === id))
    return status(400, { error: 'Agent nicht gefunden' });
  if (typeof pause === 'boolean') pc.agentPause(id, pause);
  if (typeof budgetEuro === 'number' && budgetEuro >= 0)
    pc.agentBudget(id, budgetEuro);
  return { ok: true };
}

async function entscheiden(ctx: DemoCtx) {
  const p = nurIt();
  if (p instanceof Response) return p;
  const { id, aktion, notiz, bestaetigt } = await ctx.json<{
    id: string;
    aktion: string;
    notiz?: unknown;
    bestaetigt?: unknown;
  }>();
  if (
    aktion !== 'approve' &&
    aktion !== 'reject' &&
    aktion !== 'request-revision'
  )
    return status(400, { error: 'Unbekannte Aktion' });
  // The key gesture happens in the browser (WebAuthn). Until it is checked
  // on the server, only one of two fixed texts is taken over.
  const wie =
    bestaetigt === 'Hardware-Key'
      ? 'Hardware-Key (im Browser bestätigt)'
      : bestaetigt
        ? 'Demo ohne Key'
        : '';
  const vermerk = [
    String(notiz ?? '').slice(0, 500),
    wie ? `bestätigt per ${wie} durch ${p.name}` : `durch ${p.name}`,
  ]
    .filter(Boolean)
    .join(' · ');
  try {
    return paperclip().entscheiden(id, aktion, vermerk);
  } catch (e) {
    return status(400, { error: (e as Error).message });
  }
}

async function rechteSpeichernRoute(ctx: DemoCtx) {
  const p = nurIt();
  if (p instanceof Response) return p;
  const neu = await ctx.json<RechteStand | null>().catch(() => null);
  const fehler = rechteSpeichern(neu as RechteStand, p);
  if (fehler) return status(400, { error: fehler });
  return { ok: true, stand: rechteStand() };
}

function bestellungLesen() {
  const p = nurIt();
  if (p instanceof Response) return p;
  return { bestellung: bestellung(), richtwerte: PREISE.platzhalter };
}

/** `{ firma, groesse, datenGb, agentenBudget }` orders; `{ weiter: true }` moves on (demo). */
async function bestellungSchreiben(ctx: DemoCtx) {
  const p = nurIt();
  if (p instanceof Response) return p;
  const b = await ctx
    .json<Record<string, unknown>>()
    .catch((): Record<string, unknown> => ({}));
  if (b.weiter)
    return {
      bestellung: weiter(p.name, ctx.now()),
      richtwerte: PREISE.platzhalter,
    };
  const groesse = Number(b.groesse) === 100 ? 100 : 50;
  const daten = Number(b.datenGb);
  const datenGb = DATENSTUFEN.includes(daten) ? daten : DATENSTUFEN[0]!;
  const budget = Math.max(0, Math.min(100000, Number(b.agentenBudget) || 0));
  const firma =
    typeof b.firma === 'string' && b.firma.trim()
      ? b.firma.trim().slice(0, 120)
      : 'Firma';
  return {
    bestellung: bestellen(
      firma,
      kalkulieren(groesse, datenGb, budget),
      p.name,
      ctx.now()
    ),
    richtwerte: PREISE.platzhalter,
  };
}

async function einrichten(ctx: DemoCtx) {
  const p = nurIt();
  if (p instanceof Response) return p;
  const plan = await ctx.json<EinrichtungsPlan>().catch(() => null);
  if (!plan?.firma?.name || !plan.ceo?.name)
    return status(400, { error: 'Plan unvollständig' });
  const firma = paperclip().einrichten(plan);
  return { ok: true, firma, modus: paperclip().modus };
}

function zuruecksetzen() {
  const p = nurIt();
  if (p instanceof Response) return p;
  paperclip().zuruecksetzen();
  return { ok: true };
}

/** Setup step 3: goals, agents and a brief for the CEO from the description. */
async function vorschlag(ctx: DemoCtx) {
  const p = nurIt();
  if (p instanceof Response) return p;
  const { name, beschreibung } = await ctx.json<{
    name?: string;
    beschreibung?: string;
  }>();
  return {
    ziele: ZIEL_VORSCHLAEGE.slice(0, 3),
    agenten: vorlagenFuer(`${name ?? ''}: ${beschreibung ?? ''}`),
    ceoAuftrag: `Führen Sie das digitale Team von ${name || 'uns'}: Verteilen Sie Aufgaben, achten Sie auf die Budgets und holen Sie sich Freigaben, bevor etwas nach außen geht.`,
    begruendung:
      'Aus Ihrer Beschreibung abgeleitet. Wissens-Agent ist immer dabei, damit das Second Brain gepflegt bleibt.',
    quelle: 'regel',
  };
}

defineRoutes(
  'dss',
  (r) => {
    r.get('/workspace/it/page/overview', overview);
    r.get('/workspace/it/page/ceo', ceoPage);
    r.get('/workspace/it/page/team', teamPage);
    r.get('/workspace/it/page/approvals', approvalsPage);
    r.get('/workspace/it/page/rights', rightsPage);
    r.get('/workspace/it/page/setup', setupPage);
    r.get('/workspace/it/kalkulation', kalkulation);
    r.get('/workspace/it/ceo', ceoVerlauf);
    r.post('/workspace/it/ceo', ceoSenden);
    r.post('/workspace/it/agent', agentAendern);
    r.post('/workspace/it/freigaben', entscheiden);
    r.get('/workspace/it/rechte', () => {
      const p = nurIt();
      return p instanceof Response ? p : rechteStand();
    });
    r.put('/workspace/it/rechte', rechteSpeichernRoute);
    r.get('/workspace/it/bestellung', bestellungLesen);
    r.post('/workspace/it/bestellung', bestellungSchreiben);
    r.post('/workspace/it/einrichten', einrichten);
    r.delete('/workspace/it/einrichten', zuruecksetzen);
    r.post('/workspace/it/vorschlag', vorschlag);
  },
  'workspace-it'
);

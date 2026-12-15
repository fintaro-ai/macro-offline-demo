import { newId } from '../id';
import { readJson, updateJson, writeJson } from '../store';
import type {
  EinrichtungsPlan,
  PaperclipAdapter,
  PcActivity,
  PcAgent,
  PcApproval,
  PcCompany,
  PcDashboard,
  PcGoal,
  PcIssue,
  PcOrgNode,
} from './types';
import { agentMeta } from './types';

/**
 * The digital team in the demo store, with the same objects as the agent
 * orchestration API. Runs, costs and first tasks are simulated so the
 * cockpit looks alive.
 */
export interface DemoState {
  firma: PcCompany | null;
  agenten: PcAgent[];
  ziele: PcGoal[];
  freigaben: PcApproval[];
  aufgaben: PcIssue[];
  aktivitaet: PcActivity[];
  eingerichtet: string | null;
  /** People who may approve for the digital team (the board), chosen in the setup. */
  freigeber?: string[];
}
export const PAPERCLIP_KEY = 'paperclip-demo';
const KEY = PAPERCLIP_KEY;
export const LEER: DemoState = {
  firma: null,
  agenten: [],
  ziele: [],
  freigaben: [],
  aufgaben: [],
  aktivitaet: [],
  eingerichtet: null,
};

const jetzt = () => new Date().toISOString();
const vor = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

const STARTAUFGABEN: Record<string, string[]> = {
  vertrieb: [
    'Angebot Polarwerk nachfassen',
    'Pipeline-Bericht für Freitag vorbereiten',
    'Neue Anfrage Pharma Kremstal qualifizieren',
  ],
  service: [
    'Tickets der Nacht sortieren',
    'Antwortvorschläge für 4 Kundenanfragen',
  ],
  buchhaltung: [
    'Offene Posten > 30 Tage prüfen',
    'Eingangsrechnungen Oktober abgleichen',
  ],
  projekt: [
    'Statusbericht Nordlicht aus den Notizen erstellen',
    'Risiken mit Meilensteinen abgleichen',
  ],
  wissen: [
    'Neue Vorschläge im Brain vorsortieren',
    'Dubletten im Bereich Allgemein finden',
  ],
  hr: ['Onboarding-Mappe für Neueintritte aktualisieren'],
  einkauf: ['Lieferzeiten Industrie-PCs nachfragen'],
};

function act(
  action: string,
  agentId: string | null,
  details: Record<string, unknown>,
  minVor = 0
): PcActivity {
  return {
    id: newId('a_'),
    action,
    actorType: agentId ? 'agent' : 'user',
    actorId: agentId || 'board',
    agentId,
    details,
    createdAt: vor(minVor),
  };
}

export const demoPaperclip: PaperclipAdapter = {
  modus: 'demo',

  firma() {
    return readJson<DemoState>(KEY, LEER).firma;
  },

  einrichten(plan: EinrichtungsPlan) {
    const firma: PcCompany = {
      id: newId('c_'),
      name: plan.firma.name,
      description: plan.firma.beschreibung,
      budgetMonthlyCents: Math.round(plan.firma.budgetMonatEuro * 100),
      requireBoardApprovalForNewAgents:
        plan.freigabe.neueAgentenBrauchenFreigabe,
    };
    const ceo: PcAgent = {
      id: newId('ag_'),
      name: plan.ceo.name,
      role: 'ceo',
      title: 'CEO-Agent',
      icon: 'crown',
      status: 'running',
      reportsTo: null,
      capabilities: plan.ceo.auftrag,
      budgetMonthlyCents: Math.round(plan.ceo.budgetEuro * 100),
      metadata: { workspace: { team: 'Geschäftsführung' } },
    };
    const agenten: PcAgent[] = [ceo];
    for (const a of plan.agenten) {
      const h = hash(a.name);
      agenten.push({
        id: newId('ag_'),
        name: a.name,
        role: a.rolle,
        title: a.titel,
        icon: a.icon,
        status: h % 3 === 0 ? 'running' : 'active',
        reportsTo: ceo.id,
        capabilities: a.aufgaben,
        budgetMonthlyCents: Math.round(a.budgetEuro * 100),
        metadata: { workspace: { vorlage: a.vorlage, team: a.team } },
      });
    }
    // simulated costs: 18–64 % of the budget
    for (const a of agenten)
      a.spentMonthlyCents = Math.round(
        a.budgetMonthlyCents * (0.18 + (hash(a.name) % 47) / 100)
      );
    firma.spentMonthlyCents = agenten.reduce(
      (s, a) => s + (a.spentMonthlyCents || 0),
      0
    );

    const ziele: PcGoal[] = plan.ziele.map((t) => ({
      id: newId('g_'),
      title: t,
      level: 'company',
      status: 'active',
      ownerAgentId: ceo.id,
    }));

    const aufgaben: PcIssue[] = [];
    let n = 1;
    const prefix =
      plan.firma.name
        .replace(/[^A-Za-z]/g, '')
        .slice(0, 3)
        .toUpperCase() || 'AGT';
    for (const a of agenten.slice(1)) {
      const vorlage = String(agentMeta(a).vorlage || '');
      for (const [i, t] of (
        STARTAUFGABEN[vorlage] || [
          'Erste Woche: Arbeitsweise mit dem Team abstimmen',
        ]
      ).entries()) {
        aufgaben.push({
          id: newId('i_'),
          identifier: `${prefix}-${n++}`,
          title: t,
          status: i === 0 ? 'in_progress' : i === 1 ? 'todo' : 'done',
          priority: i === 0 ? 'high' : 'medium',
          assigneeAgentId: a.id,
          createdAt: vor(60 * (i + 2)),
        });
      }
    }

    const vertrieb = agenten.find((a) => agentMeta(a).vorlage === 'vertrieb');
    const freigaben: PcApproval[] = [
      {
        id: newId('ap_'),
        type: 'approve_ceo_strategy',
        status: 'pending',
        requestedByAgentId: ceo.id,
        payload: {
          title: 'Strategie für die ersten 30 Tage',
          summary: `Ziele: ${plan.ziele.join(' · ')}. Team: ${plan.agenten.map((a) => a.name).join(', ')}.`,
          teams: plan.teams,
          konnektoren: plan.konnektoren,
        },
        decisionNote: null,
        decidedByUserId: null,
        decidedAt: null,
        createdAt: vor(3),
      },
    ];
    if (vertrieb) {
      freigaben.push({
        id: newId('ap_'),
        type: 'request_board_approval',
        status: 'pending',
        requestedByAgentId: vertrieb.id,
        payload: {
          title: '8 % Nachlass für Polarwerk',
          summary: `Polarwerk verlangt 8 % auf Angebot A-2026-114 (4,4 Mio €). Laut Preisrichtlinie braucht alles über ${plan.freigabe.rabattGrenzeProzent} % eine Freigabe.`,
          betragEuro: 352000,
          quelle: 'vertrieb/angebote/a-2026-114-polarwerk.md',
        },
        decisionNote: null,
        decidedByUserId: null,
        decidedAt: null,
        createdAt: vor(41),
      });
    }
    freigaben.push({
      id: newId('ap_'),
      type: 'hire_agent',
      status: 'pending',
      requestedByAgentId: ceo.id,
      payload: {
        title: 'Neuer Agent: Einkaufs-Agent',
        summary:
          'Lieferzeiten und Preise bei Lieferanten nachfragen, Bestellvorschläge erstellen.',
        budgetEuro: 40,
      },
      decisionNote: null,
      decidedByUserId: null,
      decidedAt: null,
      createdAt: vor(95),
    });

    const aktivitaet: PcActivity[] = [
      act('company.created', null, { name: firma.name }, 120),
      ...agenten.map((a, i) =>
        act('agent.created', a.id, { name: a.name }, 118 - i)
      ),
      ...aufgaben
        .filter((t) => t.status === 'done')
        .map((t) =>
          act(
            'issue.completed',
            t.assigneeAgentId,
            { title: t.title, identifier: t.identifier },
            30
          )
        ),
      act(
        'approval.requested',
        ceo.id,
        { title: 'Strategie für die ersten 30 Tage' },
        3
      ),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    writeJson<DemoState>(KEY, {
      firma,
      agenten,
      ziele,
      freigaben,
      aufgaben,
      aktivitaet,
      eingerichtet: jetzt(),
      freigeber: [...plan.freigabe.freigeber],
    });
    return firma;
  },

  freigeber() {
    return readJson<DemoState>(KEY, LEER).freigeber ?? null;
  },

  dashboard() {
    const s = readJson<DemoState>(KEY, LEER);
    const tage: PcDashboard['runActivity'] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      const base = s.eingerichtet && i < 3 ? 0 : 0;
      const total = s.agenten.length ? 6 + (hash(d) % 14) + base : 0;
      const failed = total ? hash(d + 'f') % 3 : 0;
      tage.push({ date: d, succeeded: total - failed, failed, total });
    }
    const spend = s.agenten.reduce((x, a) => x + (a.spentMonthlyCents || 0), 0);
    const budget = s.firma?.budgetMonthlyCents || 0;
    return {
      agents: {
        active: s.agenten.filter((a) => a.status === 'active').length,
        running: s.agenten.filter((a) => a.status === 'running').length,
        paused: s.agenten.filter((a) => a.status === 'paused').length,
        error: s.agenten.filter((a) => a.status === 'error').length,
      },
      tasks: {
        open: s.aufgaben.filter(
          (t) => t.status === 'todo' || t.status === 'backlog'
        ).length,
        inProgress: s.aufgaben.filter((t) => t.status === 'in_progress').length,
        blocked: s.aufgaben.filter((t) => t.status === 'blocked').length,
        done: s.aufgaben.filter((t) => t.status === 'done').length,
      },
      costs: {
        monthSpendCents: spend,
        monthBudgetCents: budget,
        monthUtilizationPercent: budget
          ? Math.round((spend / budget) * 100)
          : 0,
      },
      pendingApprovals: s.freigaben.filter((f) => f.status === 'pending')
        .length,
      runActivity: tage,
    };
  },

  agenten() {
    return readJson<DemoState>(KEY, LEER).agenten;
  },

  org() {
    const { agenten } = readJson<DemoState>(KEY, LEER);
    const node = (a: PcAgent): PcOrgNode => ({
      id: a.id,
      name: a.name,
      role: a.role,
      status: a.status,
      reports: agenten.filter((x) => x.reportsTo === a.id).map(node),
    });
    return agenten.filter((a) => !a.reportsTo).map(node);
  },

  ziele() {
    return readJson<DemoState>(KEY, LEER).ziele;
  },
  freigaben() {
    return readJson<DemoState>(KEY, LEER).freigaben;
  },

  freigabeAnlegen(_cid, a) {
    const f: PcApproval = {
      id: newId('ap_'),
      type: a.type,
      status: 'pending',
      requestedByAgentId: a.requestedByAgentId ?? null,
      payload: a.payload,
      decisionNote: null,
      decidedByUserId: null,
      decidedAt: null,
      createdAt: jetzt(),
    };
    updateJson<DemoState>(KEY, LEER, (s) => {
      s.freigaben.unshift(f);
      s.aktivitaet.unshift(
        act('approval.requested', f.requestedByAgentId, {
          title: f.payload.title,
        })
      );
      return s;
    });
    return f;
  },

  entscheiden(id, aktion, notiz) {
    let out: PcApproval | undefined;
    updateJson<DemoState>(KEY, LEER, (s) => {
      const f = s.freigaben.find((x) => x.id === id);
      if (!f) throw new Error('Freigabe nicht gefunden');
      if (f.status !== 'pending' && f.status !== 'revision_requested')
        throw new Error('Diese Freigabe ist schon entschieden.');
      f.status =
        aktion === 'approve'
          ? 'approved'
          : aktion === 'reject'
            ? 'rejected'
            : 'revision_requested';
      f.decisionNote = notiz ?? null;
      f.decidedAt = jetzt();
      f.decidedByUserId = 'board';
      // Effect in the demo: the hired agent appears
      if (f.type === 'hire_agent' && typeof f.payload.agentId === 'string') {
        // The agent already exists (pending_approval) and is activated or stays locked
        const ag = s.agenten.find((a) => a.id === f.payload.agentId);
        if (ag)
          ag.status =
            aktion === 'approve'
              ? 'active'
              : aktion === 'reject'
                ? 'terminated'
                : 'pending_approval';
      } else if (aktion === 'approve' && f.type === 'hire_agent') {
        const ceo = s.agenten.find((a) => a.role === 'ceo');
        const name = String(f.payload.title || 'Neuer Agent').replace(
          /^Neuer Agent:\s*/,
          ''
        );
        s.agenten.push({
          id: newId('ag_'),
          name,
          role: 'general',
          title: name,
          icon: 'bot',
          status: 'active',
          reportsTo: ceo?.id ?? null,
          capabilities: String(f.payload.summary || ''),
          budgetMonthlyCents: Math.round(
            Number(f.payload.budgetEuro || 40) * 100
          ),
          spentMonthlyCents: 0,
          metadata: {
            workspace: {
              vorlage: String(f.payload.vorlage || 'einkauf'),
              team: String(f.payload.team || 'Einkauf'),
              ...(f.payload.manufaktur
                ? { manufaktur: f.payload.manufaktur }
                : {}),
            },
          },
        });
      }
      s.aktivitaet.unshift(
        act(`approval.${f.status}`, null, { title: f.payload.title, notiz })
      );
      out = f;
      return s;
    });
    return out!;
  },

  agentEinstellen(_cid, a) {
    let out: { agent: PcAgent; freigabe: PcApproval | null } | undefined;
    updateJson<DemoState>(KEY, LEER, (s) => {
      const ceo = s.agenten.find((x) => x.role === 'ceo');
      const pflicht = s.firma?.requireBoardApprovalForNewAgents ?? true;
      const agent: PcAgent = {
        id: newId('ag_'),
        name: a.name,
        role: 'general',
        title: a.titel,
        icon: 'hammer',
        status: pflicht ? 'pending_approval' : 'active',
        reportsTo: ceo?.id ?? null,
        capabilities: a.auftrag,
        budgetMonthlyCents: Math.round(a.budgetEuro * 100),
        spentMonthlyCents: 0,
        metadata: a.metadata,
      };
      s.agenten.push(agent);
      const freigabe: PcApproval | null = pflicht
        ? {
            id: newId('ap_'),
            type: 'hire_agent',
            status: 'pending',
            requestedByAgentId: null,
            payload: {
              name: a.name,
              title: a.titel,
              agentId: agent.id,
              budgetEuro: a.budgetEuro,
              metadata: a.metadata,
            },
            decisionNote: null,
            decidedByUserId: null,
            decidedAt: null,
            createdAt: jetzt(),
          }
        : null;
      if (freigabe) s.freigaben.unshift(freigabe);
      s.aktivitaet.unshift(act('agent.hire_requested', null, { name: a.name }));
      out = { agent, freigabe };
      return s;
    });
    return out!;
  },

  aufgaben() {
    return readJson<DemoState>(KEY, LEER).aufgaben;
  },

  aufgabeAnlegen(_cid, i) {
    let out: PcIssue | undefined;
    updateJson<DemoState>(KEY, LEER, (s) => {
      const prefix = s.aufgaben[0]?.identifier?.split('-')[0] || 'AGT';
      out = {
        id: newId('i_'),
        identifier: `${prefix}-${s.aufgaben.length + 1}`,
        title: i.title,
        description: i.description,
        status: i.assigneeAgentId ? 'in_progress' : 'todo',
        priority: i.priority || 'medium',
        assigneeAgentId: i.assigneeAgentId ?? null,
        createdAt: jetzt(),
      };
      s.aufgaben.unshift(out);
      s.aktivitaet.unshift(
        act('issue.created', null, {
          title: i.title,
          identifier: out.identifier,
        })
      );
      return s;
    });
    return out!;
  },

  aktivitaet() {
    return readJson<DemoState>(KEY, LEER).aktivitaet.slice(0, 40);
  },

  agentBudget(agentId, euro) {
    updateJson<DemoState>(KEY, LEER, (s) => {
      const a = s.agenten.find((x) => x.id === agentId);
      if (a) a.budgetMonthlyCents = Math.round(euro * 100);
      return s;
    });
  },

  agentPause(agentId, pause) {
    updateJson<DemoState>(KEY, LEER, (s) => {
      const a = s.agenten.find((x) => x.id === agentId);
      if (a) a.status = pause ? 'paused' : 'active';
      s.aktivitaet.unshift(
        act(pause ? 'agent.paused' : 'agent.resumed', agentId, {
          name: a?.name,
        })
      );
      return s;
    });
  },

  zuruecksetzen() {
    writeJson(KEY, LEER);
  },
};

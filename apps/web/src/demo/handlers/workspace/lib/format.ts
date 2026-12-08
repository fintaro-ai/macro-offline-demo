export const euroCent = (c: number) =>
  `${(c / 100).toLocaleString('de-AT', { maximumFractionDigits: 0 })} €`;
export const euro = (e: number) =>
  `${e.toLocaleString('de-AT', { maximumFractionDigits: 0 })} €`;

export function wann(iso: string) {
  const d = new Date(iso);
  const diff = (Date.now() - d.getTime()) / 60000;
  if (diff < 1) return 'gerade eben';
  if (diff < 60) return `vor ${Math.round(diff)} Min.`;
  if (diff < 60 * 24) return `vor ${Math.round(diff / 60)} Std.`;
  return d.toLocaleDateString('de-AT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Europe/Vienna',
  });
}

export function datum(iso: string) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('de-AT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Europe/Vienna',
  });
}

export const STATUS_TEXT: Record<string, string> = {
  active: 'bereit',
  running: 'arbeitet',
  idle: 'bereit',
  paused: 'pausiert',
  error: 'Fehler',
  todo: 'offen',
  backlog: 'offen',
  in_progress: 'in Arbeit',
  in_review: 'in Prüfung',
  done: 'erledigt',
  blocked: 'blockiert',
  cancelled: 'abgebrochen',
  pending: 'offen',
  approved: 'freigegeben',
  rejected: 'abgelehnt',
  revision_requested: 'Rückfrage',
};

export const FREIGABE_TYP: Record<string, string> = {
  hire_agent: 'Neuer Agent',
  approve_ceo_strategy: 'Strategie des CEO',
  budget_override_required: 'Budget überschritten',
  request_board_approval: 'Entscheidung nötig',
};

export const AKTION_TEXT: Record<string, string> = {
  'company.created': 'Firma angelegt',
  'agent.created': 'Agent eingestellt',
  'issue.created': 'Aufgabe angelegt',
  'issue.completed': 'Aufgabe erledigt',
  'approval.requested': 'Freigabe angefragt',
  'approval.approved': 'freigegeben',
  'approval.rejected': 'abgelehnt',
  'approval.revision_requested': 'Rückfrage gestellt',
  'agent.paused': 'Agent pausiert',
  'agent.resumed': 'Agent fortgesetzt',
  'approval.created': 'Freigabe angefragt',
  'approval.decided': 'Freigabe entschieden',
  'goal.created': 'Ziel festgelegt',
  'goal.updated': 'Ziel geändert',
  'issue.updated': 'Aufgabe aktualisiert',
  'issue.assigned': 'Aufgabe zugewiesen',
  'company.updated': 'Firmeneinstellungen geändert',
  'agent.updated': 'Agent geändert',
  'budget.policy_upserted': 'Budget festgelegt',
};

/** Interne Vorgänge, die im Protokoll für Menschen nichts sagen. */
export const AKTION_LEISE = /wakeup|identity|heartbeat|token|session/;

/** Ereignisname → deutscher Text; Unbekanntes wird lesbar umschrieben statt englisch angezeigt. */
export function aktionText(a: string) {
  if (AKTION_TEXT[a]) return AKTION_TEXT[a];
  const [ding, tat] = a.split('.');
  const D: Record<string, string> = {
    agent: 'Agent',
    issue: 'Aufgabe',
    approval: 'Freigabe',
    goal: 'Ziel',
    company: 'Firma',
    budget: 'Budget',
    project: 'Projekt',
  };
  const T: Record<string, string> = {
    created: 'angelegt',
    updated: 'geändert',
    deleted: 'entfernt',
    completed: 'erledigt',
  };
  return `${D[ding] ?? 'Vorgang'} ${T[tat?.split('_')[0]] ?? 'aktualisiert'}`;
}

/** „1 Gespräch“ / „3 Gespräche“ */
export function anzahl(n: number, einzahl: string, mehrzahl: string) {
  return `${n} ${n === 1 ? einzahl : mehrzahl}`;
}

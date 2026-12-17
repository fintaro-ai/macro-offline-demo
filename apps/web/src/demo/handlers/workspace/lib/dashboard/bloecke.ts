/**
 * Ready-made dashboard blocks for the rule-based generator: each is the
 * tile's statement plus the `Query` statements it reads. Data stays German.
 */
import { englisch, inEnglisch } from '../sprache';
import { DASHBOARD_EN } from './englisch';

export interface Block {
  /** The tile statement's name. */
  id: string;
  label: string;
  werkzeug: string;
  stichworte: RegExp;
  queries: string[];
  kachel: string;
}

export const BLOECKE: Block[] = [
  {
    id: 'b_termine',
    label: 'Meine Termine heute',
    werkzeug: 'termine_heute',
    stichworte: /termin|kalender|heute|appointment|calendar|today/i,
    queries: [`te = Query("termine_heute", {}, {rows: []})`],
    kachel: `b_termine = Liste("Heute", te.rows, "titel", "ort", null, "zeit", "l")`,
  },
  {
    id: 'b_aufgaben',
    label: 'Meine Aufgaben',
    werkzeug: 'meine_aufgaben',
    stichworte: /aufgabe|to-?do|task/i,
    queries: [`au = Query("meine_aufgaben", {}, {rows: []})`],
    kachel: `b_aufgaben = Liste("Meine Aufgaben", au.rows, "titel", "quelle", "status", null, "l")`,
  },
  {
    id: 'b_freigaben',
    label: 'Was ich freigeben muss',
    werkzeug: 'freigaben_offen',
    stichworte: /freigabe|freigeb|genehmig|vorschl|approv/i,
    // `anzahl` is null while it loads, so "Nichts offen" never shows early
    queries: [`fr = Query("freigaben_offen", {}, {anzahl: null, rows: []})`],
    kachel: `b_freigaben = Kennzahl("Offene Freigaben", fr.anzahl === 0 ? "Nichts offen" : fr.anzahl, null, "Freigaben, die auf Sie warten", null, "s", fr.anzahl > 0 ? "/app/freigaben" : null)`,
  },
  {
    id: 'b_pipeline',
    label: 'Gewichtete Pipeline',
    werkzeug: 'pipeline',
    stichworte: /pipeline|vertrieb|verkauf|chance|sales/i,
    queries: [`pl = Query("pipeline", {}, {rows: [], gewichtet: 0, ziel: 0})`],
    // Share of the target, rounded in whole numbers: the language has no Math
    kachel: `b_pipeline = Kennzahl("Gewichtete Pipeline", pl.gewichtet, "€", pl.ziel ? (pl.gewichtet * 100 + pl.ziel / 2 - (pl.gewichtet * 100 + pl.ziel / 2) % pl.ziel) / pl.ziel + " % vom Ziel (" + pl.ziel / 1000000 + " Mio €)" : null, pl.ziel ? (pl.gewichtet >= pl.ziel ? "auf" : "ab") : null, "s")`,
  },
  {
    id: 'b_angebote',
    label: 'Volumen je Kunde',
    werkzeug: 'pipeline',
    stichworte: /angebot|kunde|volumen|offer|customer|volume/i,
    queries: [`pl = Query("pipeline", {}, {rows: [], gewichtet: 0, ziel: 0})`],
    kachel: `b_angebote = Balken("Volumen je Kunde", pl.rows.kunde, pl.rows.volumen, "€", "l")`,
  },
  {
    id: 'b_pipetab',
    label: 'Pipeline als Tabelle',
    werkzeug: 'pipeline',
    stichworte: /tabelle|liste der chancen|alle chancen|table/i,
    queries: [`pl = Query("pipeline", {}, {rows: [], gewichtet: 0, ziel: 0})`],
    kachel: `b_pipetab = Tabelle("Pipeline", pl.rows, ["kunde", "thema", "volumen", "phase", "wahrscheinlichkeit"], ["Kunde", "Thema", "Volumen", "Phase", "Chance"], ["", "", "€", "", "%"], "xl")`,
  },
  {
    id: 'b_pipering',
    label: 'Pipeline-Anteile',
    werkzeug: 'pipeline',
    stichworte: /torte|ring|anteil|kuchen|pie|share/i,
    queries: [`pl = Query("pipeline", {}, {rows: [], gewichtet: 0, ziel: 0})`],
    kachel: `b_pipering = Ring("Pipeline nach Kunde", pl.rows.kunde, pl.rows.volumen, "m")`,
  },
  {
    id: 'b_umsatz',
    label: 'Umsatz gegen Plan',
    werkzeug: 'umsatz_monate',
    stichworte: /umsatz|plan|erl[öo]s|revenue/i,
    queries: [`um = Query("umsatz_monate", {}, {rows: []})`],
    kachel: `b_umsatz = Linie("Umsatz 2026", um.rows.monat, um.rows.umsatz, um.rows.plan, "Plan", "Mio €", "l")`,
  },
  {
    id: 'b_tickets',
    label: 'Service-Tickets',
    werkzeug: 'tickets',
    stichworte: /ticket|service|st[öo]rung/i,
    queries: [`ti = Query("tickets", {}, {rows: [], gesamt: 0})`],
    kachel: `b_tickets = Ring("Offene Tickets", ti.rows.kategorie, ti.rows.anzahl, "m")`,
  },
  {
    id: 'b_projekt',
    label: 'Projektstand Nordlicht',
    werkzeug: 'projekt_status',
    stichworte: /projekt|nordlicht|fortschritt|project|progress/i,
    queries: [
      `ps = Query("projekt_status", {}, {fortschritt: 0, verbraucht: 0, ampel: "", golive: ""})`,
    ],
    kachel: `b_projekt = Fortschritt("Nordlicht – Fortschritt", ps.fortschritt, "Go-live " + ps.golive, ps.ampel, "m")`,
  },
  {
    id: 'b_budget',
    label: 'Projektbudget',
    werkzeug: 'projekt_status',
    stichworte: /budget|kosten|verbrauch|cost/i,
    queries: [
      `ps = Query("projekt_status", {}, {fortschritt: 0, verbraucht: 0, ampel: "", golive: ""})`,
    ],
    kachel: `b_budget = Kennzahl("Budget verbraucht", ps.verbraucht, "€", "von 1,2 Mio €", null, "s")`,
  },
  {
    id: 'b_meilensteine',
    label: 'Meilensteine',
    werkzeug: 'meilensteine',
    stichworte: /meilenstein|zeitplan|milestone|schedule/i,
    queries: [`ms = Query("meilensteine", {}, {rows: []})`],
    kachel: `b_meilensteine = Zeitleiste("Meilensteine", ms.rows, "titel", "datum", "stand", "l")`,
  },
  {
    id: 'b_risiken',
    label: 'Risiken',
    werkzeug: 'risiken',
    stichworte: /risik|risk/i,
    queries: [`ri = Query("risiken", {}, {rows: []})`],
    kachel: `b_risiken = Liste("Risiken", ri.rows, "titel", null, "stufe", null, "l")`,
  },
  {
    id: 'b_wissen',
    label: 'Wissenssuche',
    werkzeug: 'brain_suche',
    stichworte: /such|wissen|brain|nachschlagen|search|look up/i,
    queries: [],
    kachel: `b_wissen = Wissen("Im Brain nachsehen", null, "l")`,
  },
  {
    id: 'b_neu',
    label: 'Neu im Brain',
    werkzeug: 'wissen_neu',
    stichworte:
      /neu im brain|zuletzt|ge[äa]ndert|neuigkeit|new in the brain|recent/i,
    queries: [`wn = Query("wissen_neu", {}, {rows: []})`],
    kachel: `b_neu = Liste("Neu im Brain", wn.rows, "titel", "autor", null, null, "l")`,
  },
  {
    id: 'b_agenten',
    label: 'Digitales Team',
    werkzeug: 'agenten_status',
    stichworte: /agent|digitales team|ki-team|digital team/i,
    queries: [
      `ag = Query("agenten_status", {}, {rows: [], offeneFreigaben: 0})`,
    ],
    kachel: `b_agenten = Balken("Agenten – Ausgaben diesen Monat", ag.rows.name, ag.rows.ausgaben, "€", "l")`,
  },
  {
    id: 'b_uebergaben',
    label: 'Wissensübergaben',
    werkzeug: 'uebergaben',
    stichworte: /[üu]bergabe|offboarding|ausscheid|handover/i,
    queries: [`ue = Query("uebergaben", {}, {rows: []})`],
    kachel: `b_uebergaben = Tabelle("Wissensübergaben", ue.rows, ["person", "rolle", "abdeckung", "gespraeche", "austritt"], ["Person", "Rolle", "Abdeckung", "Gespräche", "Austritt"], ["", "", "%", "", ""], "xl", "/uebergabe")`,
  },
  {
    id: 'b_kampagnen',
    label: 'Kampagnen',
    werkzeug: 'kampagnen',
    stichworte: /kampagne|marketing|newsletter|messe|campaign/i,
    queries: [`ka = Query("kampagnen", {}, {neu: 0, rows: []})`],
    kachel: `b_kampagnen = Tabelle("Kampagnen", ka.rows, ["kampagne", "kanal", "leads", "status"], ["Kampagne", "Kanal", "Leads", "Status"], ["", "", "", ""], "l")`,
  },
  {
    id: 'b_leads',
    label: 'Neue Leads',
    werkzeug: 'kampagnen',
    stichworte: /lead|interessent|prospect/i,
    queries: [`ka = Query("kampagnen", {}, {neu: 0, rows: []})`],
    kachel: `b_leads = Kennzahl("Neue Leads diese Woche", ka.neu, null, "aus allen Kampagnen", "auf", "s")`,
  },
  {
    id: 'b_post',
    label: 'Posteingang',
    werkzeug: 'posteingang',
    stichworte: /post|mail|e-mail|anfrage|eingang|inbox|enquir/i,
    queries: [`pe = Query("posteingang", {}, {rows: []})`],
    kachel: `b_post = Liste("Posteingang", pe.rows, "betreff", "von", null, "zeit", "l")`,
  },
  {
    id: 'b_rechnungen',
    label: 'Offene Rechnungen',
    werkzeug: 'rechnungen_offen',
    stichworte: /rechnung|offene posten|zahlung|mahnung|invoice|payment/i,
    queries: [
      `re = Query("rechnungen_offen", {}, {summe: 0, anzahl: 0, rows: []})`,
    ],
    kachel: `b_rechnungen = Tabelle("Offene Rechnungen", re.rows, ["kunde", "betrag", "faellig", "status"], ["Kunde", "Betrag", "Fällig", "Status"], ["", "€", "", ""], "l")`,
  },
  {
    id: 'b_stoerungen',
    label: 'Störungen & Wartung',
    werkzeug: 'stoerungen',
    stichworte: /st[öo]rung|wartung|anlage|maschine|fault|maintenance|machine/i,
    queries: [`st = Query("stoerungen", {}, {rows: []})`],
    kachel: `b_stoerungen = Liste("Störungen & Wartung", st.rows, "anlage", "meldung", "stufe", null, "l")`,
  },
];

/**
 * Tiles a role starts with when it has made no wishes, beyond its
 * department's template (`abteilungen.ts`): the IT admin's.
 */
export const STANDARD: Record<string, string[]> = {
  it: ['b_freigaben', 'b_agenten', 'b_termine', 'b_aufgaben', 'b_neu'],
};

/** A block's chip label in the world's language. */
export function blockLabel(label: string): string {
  return englisch() ? (DASHBOARD_EN[label] ?? label) : label;
}

export function programmAus(
  titel: string,
  untertitel: string,
  ids: string[]
): string {
  const bl = ids
    .map((id) => BLOECKE.find((b) => b.id === id))
    .filter((b): b is Block => b !== undefined);
  const queries = [...new Set(bl.flatMap((b) => b.queries))];
  return inEnglisch(
    [
      `root = Dashboard(${JSON.stringify(titel)}, [${bl.map((b) => b.id).join(', ')}], ${JSON.stringify(untertitel)})`,
      ...bl.map((b) => b.kachel),
      ...queries,
    ].join('\n'),
    DASHBOARD_EN
  );
}

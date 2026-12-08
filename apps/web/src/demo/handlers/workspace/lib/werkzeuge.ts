/**
 * Data tools for the dashboard's `Query()`. Each tool checks in the backend
 * whether the person has one of its groups. In production the same tools
 * come from connectors (CRM, ERP …); here they return demo data that fits
 * the brain. The brain area plugs its search in with `brainAnbinden`.
 */
import { paperclip } from './paperclip';
import type { Persona } from './personas';

export { WERKZEUG_LABEL, werkzeugLabel } from './werkzeug-label';

/** The OpenUI tool description (name, description, JSON schemas). */
export interface ToolSpec {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
}

export interface Werkzeug {
  spec: ToolSpec;
  /** At least one needed; `alle` = everyone */
  gruppen: string[];
  run: (p: Persona, args: Record<string, unknown>) => unknown;
}

/** What the brain tools need from the brain area. */
export interface BrainAnbindung {
  /** Open proposals the person may approve */
  offeneFreigaben(
    p: Persona
  ): { titel: string; art: string; autor: string; bereich: string }[];
  /** Recently changed notes the person may see */
  neu(p: Persona): {
    titel: string;
    pfad: string;
    aktualisiert: string;
    autor: string;
  }[];
  /** Search hits the person may see (one per note, readable excerpt) */
  suche(
    p: Persona,
    frage: string,
    filter: { abteilung?: string; projekt?: string }
  ): { titel: string; pfad: string; ausschnitt: string }[];
}

let brainTeil: BrainAnbindung | null = null;

export function brainAnbinden(b: BrainAnbindung): void {
  brainTeil = b;
}

const obj = (props: Record<string, unknown>) => ({
  type: 'object',
  properties: props,
});
const rows = (item: Record<string, unknown>) => ({
  type: 'array',
  items: obj(item),
});
const S = { type: 'string' };
const N = { type: 'number' };

const PIPELINE = [
  {
    kunde: 'Polarwerk AG',
    thema: 'Kühlanlage Graz-Süd',
    volumen: 4400000,
    phase: 'Verhandlung',
    wahrscheinlichkeit: 60,
  },
  {
    kunde: 'Pharma Kremstal',
    thema: 'Reinraum-Kühlung',
    volumen: 1700000,
    phase: 'Angebot',
    wahrscheinlichkeit: 40,
  },
  {
    kunde: 'Hafenlogistik Berger',
    thema: 'Erweiterung Sortieranlage',
    volumen: 900000,
    phase: 'Erstgespräch',
    wahrscheinlichkeit: 30,
  },
  {
    kunde: 'Molkerei Innviertel',
    thema: 'Service-Rahmenvertrag',
    volumen: 300000,
    phase: 'Abschluss',
    wahrscheinlichkeit: 90,
  },
];

const MONATE = [
  'Jän',
  'Feb',
  'Mär',
  'Apr',
  'Mai',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Okt',
];
const UMSATZ = [2.3, 2.6, 2.9, 2.7, 3.1, 3.0, 2.4, 2.2, 3.3, 3.5];
const PLAN = [2.6, 2.7, 2.8, 2.8, 2.9, 2.9, 2.6, 2.5, 3.0, 3.1];

type Aufgabe = {
  titel: string;
  status: string;
  faellig: string;
  quelle: string;
};
type Termin = { zeit: string; titel: string; ort: string };
type Post = { betreff: string; von: string; zeit: string };

/** Day data per profile; a person gets their own or their department's. */
const AUFGABEN: Record<string, Aufgabe[]> = {
  vertrieb: [
    {
      titel: 'Polarwerk: Antwort auf 8 % Nachlass vorbereiten',
      status: 'offen',
      faellig: 'heute',
      quelle: 'Vertriebs-Agent',
    },
    {
      titel: 'Hafenlogistik Berger: Erstgespräch vorbereiten',
      status: 'offen',
      faellig: '19.11.',
      quelle: 'Kalender',
    },
    {
      titel: 'Pharma Kremstal: technische Rückfragen klären',
      status: 'in Arbeit',
      faellig: 'Freitag',
      quelle: 'E-Mail',
    },
    {
      titel: 'Servicevertrag Polarwerk verlängern ansprechen',
      status: 'offen',
      faellig: 'Dezember',
      quelle: 'Brain',
    },
  ],
  projekte: [
    {
      titel: 'Gateway-Termin mit Lieferant bestätigen',
      status: 'in Arbeit',
      faellig: 'heute',
      quelle: 'Projekt-Agent',
    },
    {
      titel: 'Testbetrieb Linie 3: Wochenende freigeben lassen',
      status: 'offen',
      faellig: 'Freitag',
      quelle: 'Jour fixe',
    },
    {
      titel: 'Wissensübergabe Erich Moser: S5-Belegung prüfen',
      status: 'offen',
      faellig: 'nächste Woche',
      quelle: 'Brain',
    },
  ],
  it: [
    {
      titel: 'Strategie des CEO-Agenten freigeben',
      status: 'offen',
      faellig: 'heute',
      quelle: 'Digitales Team',
    },
    {
      titel: 'Gruppen für neue Mitarbeitende anlegen',
      status: 'offen',
      faellig: 'Mittwoch',
      quelle: 'Anmeldedienst',
    },
    {
      titel: 'Backup-Test Server',
      status: 'erledigt',
      faellig: 'gestern',
      quelle: 'Wartung',
    },
  ],
  office: [
    {
      titel: 'Eingangsrechnungen Oktober freigeben',
      status: 'offen',
      faellig: 'heute',
      quelle: 'Buchhaltungs-Agent',
    },
    {
      titel: 'Onboarding-Mappe Jänner aktualisieren',
      status: 'offen',
      faellig: 'Ende Monat',
      quelle: 'HR-Agent',
    },
    {
      titel: 'Lieferschein Schaltschränke prüfen',
      status: 'in Arbeit',
      faellig: 'morgen',
      quelle: 'Einkauf',
    },
  ],
  gf: [
    {
      titel: 'Nachlass Polarwerk entscheiden',
      status: 'offen',
      faellig: 'heute',
      quelle: 'Vertriebs-Agent',
    },
    {
      titel: 'Quartalszahlen mit Finanzen durchgehen',
      status: 'offen',
      faellig: 'Donnerstag',
      quelle: 'Kalender',
    },
    {
      titel: 'Statusbericht Nordlicht lesen',
      status: 'in Arbeit',
      faellig: 'Freitag',
      quelle: 'Projekt-Agent',
    },
  ],
  technik: [
    {
      titel: 'Schnittstelle Altsteuerung S5 testen',
      status: 'in Arbeit',
      faellig: 'heute',
      quelle: 'Projekt Nordlicht',
    },
    {
      titel: 'Release-Notizen Version 4.2 prüfen',
      status: 'offen',
      faellig: 'Mittwoch',
      quelle: 'Release-Agent',
    },
    {
      titel: 'Support-Tickets der Woche einordnen',
      status: 'offen',
      faellig: 'Freitag',
      quelle: 'Service-Agent',
    },
  ],
  marketing: [
    {
      titel: 'Messe-Leads Kältetechnik Wels nachfassen',
      status: 'offen',
      faellig: 'heute',
      quelle: 'Marketing-Agent',
    },
    {
      titel: 'Newsletter Dezember freigeben',
      status: 'in Arbeit',
      faellig: 'Donnerstag',
      quelle: 'E-Mail',
    },
  ],
};

const TERMINE: Record<string, Termin[]> = {
  vertrieb: [
    { zeit: '09:00', titel: 'Vertriebsrunde', ort: 'Besprechung 2' },
    {
      zeit: '11:30',
      titel: 'Telefonat Markus Reiter (Polarwerk)',
      ort: 'Telefon',
    },
    { zeit: '15:00', titel: 'Angebotsklärung Pharma Kremstal', ort: 'Teams' },
  ],
  projekte: [
    { zeit: '08:30', titel: 'Jour fixe Nordlicht', ort: 'Halle 3' },
    { zeit: '13:00', titel: 'Lieferant Gateway', ort: 'Teams' },
  ],
  it: [
    {
      zeit: '10:00',
      titel: 'Freigaben des digitalen Teams durchgehen',
      ort: 'Büro',
    },
    { zeit: '14:00', titel: 'Wartungsfenster vorbereiten', ort: 'Serverraum' },
  ],
  office: [
    { zeit: '09:30', titel: 'Zahlungslauf vorbereiten', ort: 'Büro' },
    {
      zeit: '14:00',
      titel: 'Bewerbungsgespräch Support',
      ort: 'Besprechung 1',
    },
  ],
  gf: [
    { zeit: '08:00', titel: 'Wochenrunde Leitung', ort: 'Besprechung 1' },
    { zeit: '11:00', titel: 'Kundentermin Polarwerk', ort: 'Graz' },
    { zeit: '16:00', titel: 'Budget 2027', ort: 'Teams' },
  ],
  technik: [
    { zeit: '09:15', titel: 'Daily', ort: 'Teams' },
    { zeit: '13:30', titel: 'Abstimmung Schnittstelle S5', ort: 'Halle 3' },
  ],
  marketing: [
    { zeit: '10:00', titel: 'Kampagnen-Review', ort: 'Besprechung 2' },
  ],
};

const POST: Record<string, Post[]> = {
  standard: [
    {
      betreff: 'Betriebsurlaub: Bitte Urlaubswünsche eintragen',
      von: 'Personalabteilung',
      zeit: '08:12',
    },
    {
      betreff: 'Neue Richtlinie Reisekosten',
      von: 'Geschäftsführung',
      zeit: 'gestern',
    },
  ],
  vertrieb: [
    {
      betreff: 'AW: Angebot A-2026-114 – Rückfrage Nachlass',
      von: 'Polarwerk AG',
      zeit: '09:41',
    },
    {
      betreff: 'Terminbestätigung Erstgespräch',
      von: 'Hafenlogistik Berger',
      zeit: '08:55',
    },
    {
      betreff: 'Messe-Leads zur Nachverfolgung',
      von: 'Marketing',
      zeit: 'gestern',
    },
  ],
  projekte: [
    {
      betreff: 'Lieferzeit Industrie-PCs bestätigt',
      von: 'Einkauf',
      zeit: '10:02',
    },
    {
      betreff: 'Abnahmetermin Schnittstelle',
      von: 'Lukas Mayer',
      zeit: '09:20',
    },
  ],
};

/** The data profile of a person: their department's (IT for the IT). */
export function datenProfil(p: Persona): string {
  return (
    (
      {
        IT: 'it',
        Vertrieb: 'vertrieb',
        Projekte: 'projekte',
        'Office / Verwaltung': 'office',
        Geschäftsführung: 'gf',
        Technik: 'technik',
        Marketing: 'marketing',
      } as Record<string, string>
    )[p.abteilung] ?? ''
  );
}

const W: Record<string, Werkzeug> = {
  pipeline: {
    gruppen: ['vertrieb', 'gf'],
    spec: {
      name: 'pipeline',
      description:
        'Vertriebs-Pipeline: offene Verkaufschancen mit Volumen in €, Phase und Wahrscheinlichkeit in %. gewichtet = Summe Volumen×Wahrscheinlichkeit, ziel = Auftragsziel des Quartals.',
      inputSchema: obj({}),
      outputSchema: obj({
        rows: rows({
          kunde: S,
          thema: S,
          volumen: N,
          phase: S,
          wahrscheinlichkeit: N,
        }),
        gewichtet: N,
        ziel: N,
      }),
    },
    run: () => ({
      rows: PIPELINE,
      gewichtet: PIPELINE.reduce(
        (s, r) => s + (r.volumen * r.wahrscheinlichkeit) / 100,
        0
      ),
      ziel: 5000000,
    }),
  },
  umsatz_monate: {
    gruppen: ['vertrieb', 'it', 'gf'],
    spec: {
      name: 'umsatz_monate',
      description: 'Umsatz und Plan je Monat 2026 in Mio €.',
      inputSchema: obj({}),
      outputSchema: obj({ rows: rows({ monat: S, umsatz: N, plan: N }) }),
    },
    run: () => ({
      rows: MONATE.map((m, i) => ({
        monat: m,
        umsatz: UMSATZ[i],
        plan: PLAN[i],
      })),
    }),
  },
  projekt_status: {
    gruppen: ['nordlicht'],
    spec: {
      name: 'projekt_status',
      description:
        'Kennzahlen Projekt Nordlicht: Budget und Verbrauch in €, Fortschritt in %, Ampel (gruen|gelb|rot), Go-live-Datum.',
      inputSchema: obj({}),
      outputSchema: obj({
        name: S,
        budget: N,
        verbraucht: N,
        fortschritt: N,
        ampel: S,
        golive: S,
      }),
    },
    run: () => ({
      name: 'Projekt Nordlicht',
      budget: 1200000,
      verbraucht: 740000,
      fortschritt: 58,
      ampel: 'gelb',
      golive: '15.01.2027',
    }),
  },
  meilensteine: {
    gruppen: ['nordlicht'],
    spec: {
      name: 'meilensteine',
      description:
        'Meilensteine Projekt Nordlicht mit Termin und Stand (erledigt|verzoegert|offen).',
      inputSchema: obj({}),
      outputSchema: obj({ rows: rows({ titel: S, datum: S, stand: S }) }),
    },
    run: () => ({
      rows: [
        {
          titel: 'Anforderungen abgenommen',
          datum: '30.04.2026',
          stand: 'erledigt',
        },
        { titel: 'Hardware geliefert', datum: '15.07.2026', stand: 'erledigt' },
        {
          titel: 'Schnittstelle Altsteuerung S5',
          datum: '27.11.2026',
          stand: 'verzoegert',
        },
        { titel: 'Testbetrieb Linie 3', datum: '07.12.2026', stand: 'offen' },
        {
          titel: 'Schulung Schichtleiter',
          datum: '11.01.2027',
          stand: 'offen',
        },
        { titel: 'Go-live', datum: '15.01.2027', stand: 'offen' },
      ],
    }),
  },
  risiken: {
    gruppen: ['nordlicht'],
    spec: {
      name: 'risiken',
      description:
        'Risiken Projekt Nordlicht mit Einstufung (hoch|mittel|niedrig).',
      inputSchema: obj({}),
      outputSchema: obj({ rows: rows({ titel: S, stufe: S }) }),
    },
    run: () => ({
      rows: [
        {
          titel:
            'Nur Erich Moser kennt die S5-Sonderbelegung (Pension Ende 2026)',
          stufe: 'hoch',
        },
        { titel: 'Lieferzeit Industrie-PCs 10 Wochen', stufe: 'mittel' },
        { titel: 'Testbetrieb nur am Wochenende', stufe: 'niedrig' },
      ],
    }),
  },
  meine_aufgaben: {
    gruppen: ['alle'],
    spec: {
      name: 'meine_aufgaben',
      description:
        'Aufgaben der angemeldeten Person mit Status und Fälligkeit.',
      inputSchema: obj({}),
      outputSchema: obj({
        rows: rows({ titel: S, status: S, faellig: S, quelle: S }),
      }),
    },
    run: (p) => ({ rows: AUFGABEN[datenProfil(p)] ?? [] }),
  },
  termine_heute: {
    gruppen: ['alle'],
    spec: {
      name: 'termine_heute',
      description: 'Heutige Termine der angemeldeten Person.',
      inputSchema: obj({}),
      outputSchema: obj({ rows: rows({ zeit: S, titel: S, ort: S }) }),
    },
    run: (p) => ({ rows: TERMINE[datenProfil(p)] ?? [] }),
  },
  freigaben_offen: {
    gruppen: ['alle'],
    spec: {
      name: 'freigaben_offen',
      description:
        'Offene Wissens-Vorschläge, die die Person freigeben darf, mit Art (neu|ergaenzung|korrektur|widerspruch).',
      inputSchema: obj({}),
      outputSchema: obj({
        anzahl: N,
        rows: rows({ titel: S, art: S, autor: S, bereich: S }),
      }),
    },
    run: (p) => {
      const l = brainTeil?.offeneFreigaben(p) ?? [];
      return { anzahl: l.length, rows: l };
    },
  },
  wissen_neu: {
    gruppen: ['alle'],
    spec: {
      name: 'wissen_neu',
      description:
        'Zuletzt geänderte Notizen im Second Brain, die die Person sehen darf.',
      inputSchema: obj({}),
      outputSchema: obj({
        rows: rows({ titel: S, pfad: S, aktualisiert: S, autor: S }),
      }),
    },
    run: (p) => ({ rows: (brainTeil?.neu(p) ?? []).slice(0, 6) }),
  },
  brain_suche: {
    gruppen: ['alle'],
    spec: {
      name: 'brain_suche',
      description:
        'Durchsucht das Second Brain (nur erlaubte Notizen). Argument frage (string); optional abteilung bzw. projekt (ID) zum Eingrenzen.',
      inputSchema: obj({ frage: S, abteilung: S, projekt: S }),
      outputSchema: obj({ rows: rows({ titel: S, pfad: S, ausschnitt: S }) }),
    },
    run: (p, a) => {
      const filter = {
        ...(typeof a.abteilung === 'string' && a.abteilung
          ? { abteilung: a.abteilung }
          : {}),
        ...(typeof a.projekt === 'string' && a.projekt
          ? { projekt: a.projekt }
          : {}),
      };
      return {
        rows: (brainTeil?.suche(p, String(a.frage || ''), filter) ?? []).slice(
          0,
          5
        ),
      };
    },
  },
  kampagnen: {
    gruppen: ['vertrieb', 'marketing'],
    spec: {
      name: 'kampagnen',
      description:
        'Marketing-Kampagnen: Kanal, neue Leads, Status. neu = neue Leads diese Woche.',
      inputSchema: obj({}),
      outputSchema: obj({
        neu: N,
        rows: rows({ kampagne: S, kanal: S, leads: N, status: S }),
      }),
    },
    run: () => ({
      neu: 23,
      rows: [
        {
          kampagne: 'Messe Kältetechnik Wels',
          kanal: 'Messe',
          leads: 11,
          status: 'läuft',
        },
        {
          kampagne: 'Newsletter November',
          kanal: 'E-Mail',
          leads: 7,
          status: 'läuft',
        },
        {
          kampagne: 'LinkedIn Servicevertrag',
          kanal: 'Social',
          leads: 5,
          status: 'geplant',
        },
      ],
    }),
  },
  posteingang: {
    gruppen: ['alle'],
    spec: {
      name: 'posteingang',
      description:
        'Wichtige ungelesene E-Mails und Anfragen der angemeldeten Person (Demo-Daten).',
      inputSchema: obj({}),
      outputSchema: obj({ rows: rows({ betreff: S, von: S, zeit: S }) }),
    },
    run: (p) => ({ rows: POST[datenProfil(p)] ?? POST.standard }),
  },
  rechnungen_offen: {
    gruppen: ['vertrieb', 'it', 'office', 'gf'],
    spec: {
      name: 'rechnungen_offen',
      description:
        'Offene Ausgangsrechnungen: Summe in €, Anzahl, Liste mit Kunde, Betrag, Fälligkeit, Status (offen|überfällig).',
      inputSchema: obj({}),
      outputSchema: obj({
        summe: N,
        anzahl: N,
        rows: rows({ kunde: S, betrag: N, faellig: S, status: S }),
      }),
    },
    run: () => {
      const r = [
        {
          kunde: 'Molkerei Innviertel',
          betrag: 48200,
          faellig: '20.11.',
          status: 'offen',
        },
        {
          kunde: 'Hafenlogistik Berger',
          betrag: 12900,
          faellig: '05.11.',
          status: 'überfällig',
        },
        {
          kunde: 'Pharma Kremstal',
          betrag: 86400,
          faellig: '28.11.',
          status: 'offen',
        },
      ];
      return {
        summe: r.reduce((a, x) => a + x.betrag, 0),
        anzahl: r.length,
        rows: r,
      };
    },
  },
  stoerungen: {
    gruppen: ['technik', 'it'],
    spec: {
      name: 'stoerungen',
      description:
        'Aktuelle Störungen und Wartungen an Anlagen mit Stufe (hoch|mittel|niedrig).',
      inputSchema: obj({}),
      outputSchema: obj({ rows: rows({ anlage: S, meldung: S, stufe: S }) }),
    },
    run: () => ({
      rows: [
        {
          anlage: 'Linie 3 – Presse',
          meldung: 'Hydraulikdruck schwankt',
          stufe: 'mittel',
        },
        {
          anlage: 'Kühlhalle 2',
          meldung: 'Wartung fällig in 3 Tagen',
          stufe: 'niedrig',
        },
        {
          anlage: 'Förderband B',
          meldung: 'Sensor getauscht, beobachten',
          stufe: 'niedrig',
        },
      ],
    }),
  },
  agenten_status: {
    gruppen: ['it', 'gf'],
    spec: {
      name: 'agenten_status',
      description:
        'Digitales Team: Agenten mit Status, Ausgaben und Budget in €.',
      inputSchema: obj({}),
      outputSchema: obj({
        rows: rows({ name: S, status: S, ausgaben: N, budget: N }),
        offeneFreigaben: N,
      }),
    },
    run: () => {
      const pc = paperclip();
      const f = pc.firma();
      if (!f) return { rows: [], offeneFreigaben: 0 };
      return {
        rows: pc.agenten(f.id).map((x) => ({
          name: x.name,
          status: x.status,
          ausgaben: (x.spentMonthlyCents || 0) / 100,
          budget: x.budgetMonthlyCents / 100,
        })),
        offeneFreigaben: pc
          .freigaben(f.id)
          .filter((x) => x.status === 'pending').length,
      };
    },
  },
  tickets: {
    gruppen: ['vertrieb', 'it', 'projekte', 'technik'],
    spec: {
      name: 'tickets',
      description: 'Offene Service-Tickets je Kategorie und Anzahl.',
      inputSchema: obj({}),
      outputSchema: obj({ rows: rows({ kategorie: S, anzahl: N }), gesamt: N }),
    },
    run: () => {
      const r = [
        { kategorie: 'Störung', anzahl: 7 },
        { kategorie: 'Ersatzteil', anzahl: 12 },
        { kategorie: 'Wartung', anzahl: 5 },
        { kategorie: 'Frage', anzahl: 9 },
      ];
      return { rows: r, gesamt: r.reduce((s, x) => s + x.anzahl, 0) };
    },
  },
  uebergaben: {
    gruppen: ['office'],
    spec: {
      name: 'uebergaben',
      description:
        'Laufende Wissensübergaben (Offboarding) mit Abdeckung in % und Gesprächen.',
      inputSchema: obj({}),
      outputSchema: obj({
        rows: rows({
          person: S,
          rolle: S,
          abdeckung: N,
          gespraeche: N,
          austritt: S,
        }),
      }),
    },
    run: () => ({
      rows: [
        {
          person: 'Erich Moser',
          rolle: 'Leitung Instandhaltung',
          abdeckung: 62,
          gespraeche: 3,
          austritt: '31.12.2026',
        },
      ],
    }),
  },
};

export function werkzeugeFuer(p: Persona): Werkzeug[] {
  return Object.values(W).filter(
    (w) =>
      w.gruppen.includes('alle') || w.gruppen.some((g) => p.gruppen.includes(g))
  );
}

/** Runs a tool for the person; throws `Unbekanntes Werkzeug …` or `Kein Zugriff`. */
export function werkzeugAusfuehren(
  p: Persona,
  name: string,
  args: Record<string, unknown>
): unknown {
  const w = Object.hasOwn(W, name) ? W[name] : undefined;
  if (!w) throw new Error(`Unbekanntes Werkzeug ${name}`);
  if (!werkzeugeFuer(p).includes(w)) throw new Error('Kein Zugriff');
  return w.run(p, args);
}

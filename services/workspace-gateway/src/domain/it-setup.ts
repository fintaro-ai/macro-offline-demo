/**
 * The IT level's own parts that need no external system: the package price
 * (placeholders), the server order record and the rule-based setup
 * suggestion. Ported from the demo backend (`lib/it/preise.ts`,
 * `lib/it/bestellung.ts`, `lib/vorlagen.ts`); a language model may replace
 * the suggestion rules later (spec question 10), a vendor system the order
 * record (question 12).
 */
import {
  type ItCalculation,
  type ItOrder,
  type ItSuggestion,
  ORDER_STEPS,
} from '../../../../apps/web/src/features/workspace-shell/queries/it/types';
import type { TenantStore } from '../store/json-store';

/** Guide prices: PLACEHOLDERS until they are settled. Change values only here. */
export const PREISE = {
  platzhalter: true,
  paket: {
    50: { groesse: 'M', nutzer: 'bis 50 Nutzer', einmalig: 16000 },
    100: { groesse: 'L', nutzer: 'bis 100 Nutzer', einmalig: 20000 },
  },
  datenInklusiveGb: 500,
  datenStufeGb: 500,
  datenStufeEinmalig: 500,
  wartungMonat: 320,
  agentenReserve: 1.2,
} as const;

export const DATENSTUFEN: readonly number[] = [500, 1000, 1500, 2000];

export type Groesse = 50 | 100;

export function kalkulieren(
  groesse: Groesse,
  datenGb: number,
  agentenBudgetMonat: number
): ItCalculation {
  const paket = PREISE.paket[groesse];
  const name = `Server ${paket.groesse}`;
  const stufen = Math.max(
    0,
    Math.ceil((datenGb - PREISE.datenInklusiveGb) / PREISE.datenStufeGb)
  );

  const einmalig = [
    {
      posten: `${name}: Hardware, Einrichtung & Onboarding`,
      euro: paket.einmalig,
    },
    ...(stufen
      ? [
          {
            posten: `Zusätzlicher Speicher (+${stufen * PREISE.datenStufeGb} GB)`,
            euro: stufen * PREISE.datenStufeEinmalig,
          },
        ]
      : []),
  ];
  const monatlich = [
    { posten: 'Wartung & Support inkl. Cloud-Abo', euro: PREISE.wartungMonat },
    {
      posten: 'Agenten-Budget (Obergrenze inkl. 20 % Reserve)',
      euro: Math.ceil(agentenBudgetMonat * PREISE.agentenReserve),
    },
  ];

  return {
    paket: name,
    nutzer: paket.nutzer,
    datenGb,
    einmalig,
    monatlich,
    summeEinmalig: einmalig.reduce((sum, x) => sum + x.euro, 0),
    summeMonatlich: monatlich.reduce((sum, x) => sum + x.euro, 0),
  };
}

/** Size, data tier and budget from untrusted input, as the demo clamps them. */
export function paketWahl(input: {
  groesse?: unknown;
  datenGb?: unknown;
  budget?: unknown;
}): { groesse: Groesse; datenGb: number; budget: number } {
  const daten = Number(input.datenGb);
  return {
    groesse: Number(input.groesse) === 100 ? 100 : 50,
    datenGb: DATENSTUFEN.includes(daten) ? daten : 500,
    budget: Math.max(0, Math.min(100_000, Number(input.budget) || 0)),
  };
}

const ORDER_KEY = 'bestellung';

export function bestellung(store: TenantStore): ItOrder | null {
  return store.read<ItOrder | null>(ORDER_KEY, null);
}

/** A four-digit order number part from a random value (not `Math.random`). */
function vierStellen(): string {
  const [wert = 0] = crypto.getRandomValues(new Uint32Array(1));
  return String(1000 + (wert % 9000));
}

/**
 * Places the order. A repeat order while still `bestellt` replaces company
 * and calculation; after that the order stays as it is.
 */
export function bestellen(
  store: TenantStore,
  firma: string,
  kalkulation: ItCalculation,
  wer: string,
  jetzt: Date
): ItOrder {
  const neu = store.update<ItOrder | null>(ORDER_KEY, null, (alt) => {
    if (alt) {
      return alt.status === 'bestellt' ? { ...alt, firma, kalkulation } : alt;
    }
    return {
      nummer: `WS-${jetzt.getUTCFullYear()}-${vierStellen()}`,
      firma,
      kalkulation,
      bestelltVon: wer,
      status: 'bestellt',
      verlauf: [{ schritt: 'bestellt', wann: jetzt.toISOString(), wer }],
    };
  });
  if (!neu) throw new Error('Bestellung wurde nicht gespeichert');
  return neu;
}

/**
 * Moves the order one step on and logs it. Local runs only: in operation a
 * vendor reports the steps (spec question 12).
 */
export function weiter(
  store: TenantStore,
  wer: string,
  jetzt: Date
): ItOrder | null {
  return store.update<ItOrder | null>(ORDER_KEY, null, (b) => {
    if (!b) return b;
    const naechster = ORDER_STEPS[ORDER_STEPS.indexOf(b.status) + 1];
    if (!naechster) return b;
    return {
      ...b,
      status: naechster,
      verlauf: [
        ...b.verlauf,
        { schritt: naechster, wann: jetzt.toISOString(), wer },
      ],
    };
  });
}

/** Agent templates by keyword (template id -> words that suggest it). */
const VORLAGEN_STICHWORTE: Record<string, readonly string[]> = {
  vertrieb: ['vertrieb', 'angebot', 'kunde', 'verkauf', 'pipeline', 'lead'],
  service: ['service', 'support', 'ticket', 'anfrage', 'kunde', 'reklamation'],
  buchhaltung: [
    'rechnung',
    'buchhaltung',
    'finanzen',
    'zahlung',
    'liquiditaet',
    'controlling',
  ],
  projekt: ['projekt', 'meilenstein', 'termin', 'planung', 'bau', 'umsetzung'],
  wissen: ['wissen', 'dokumentation', 'brain', 'handbuch'],
  hr: ['personal', 'hr', 'mitarbeiter', 'onboarding', 'offboarding', 'urlaub'],
  einkauf: ['einkauf', 'lieferant', 'bestellung', 'material', 'lager'],
};

export const ZIEL_VORSCHLAEGE: readonly string[] = [
  'Angebote innerhalb von 48 Stunden beantworten',
  'Wissen von ausscheidenden Mitarbeitenden sichern',
  'Kundenanfragen am selben Tag beantworten',
  'Monatsabschluss in 3 Tagen statt 8',
  'Projektstatus jeden Freitag automatisch',
  'Offene Posten über 30 Tage halbieren',
];

/** Setup step 3 by rules: matching templates, then the base team (max 5). */
export function vorschlag(name: string, beschreibung: string): ItSuggestion {
  const text = `${name}: ${beschreibung}`.toLowerCase();
  const treffer = Object.entries(VORLAGEN_STICHWORTE)
    .filter(([, worte]) => worte.some((w) => text.includes(w)))
    .map(([id]) => id);
  const agenten = [
    ...new Set([...treffer, 'vertrieb', 'service', 'wissen']),
  ].slice(0, 5);

  return {
    ziele: ZIEL_VORSCHLAEGE.slice(0, 3),
    agenten,
    ceoAuftrag: `Führen Sie das digitale Team von ${name || 'uns'}: Verteilen Sie Aufgaben, achten Sie auf die Budgets und holen Sie sich Freigaben, bevor etwas nach außen geht.`,
    begruendung:
      'Aus Ihrer Beschreibung abgeleitet. Wissens-Agent ist immer dabei, damit das Second Brain gepflegt bleibt.',
    quelle: 'regel',
  };
}

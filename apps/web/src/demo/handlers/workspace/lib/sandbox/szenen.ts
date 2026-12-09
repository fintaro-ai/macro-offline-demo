/**
 * Demo scenes for the sandbox page: what an agent's screen (browser or
 * Windows) shows right now. Declarative; the browser and this backend
 * compute the same progress from them (`components/work/model/sandbox.ts`).
 * In operation the picture would come from the sandbox as a live view.
 * Every company and person is invented.
 */
import type { Scene } from '@app/features/workspace-shell/components/work/model/sandbox';
import { DEMO_DOMAIN } from '../../../../seed/world';
import { ALPENBLICK_DOMAIN } from '../../../../seed/world/alpenblick';

const ANGEBOTE = [
  ['A-2026-114', 'Polarwerk AG', 'Kühlanlage Graz', '48.200 €', '12 Tage'],
  ['A-2026-117', 'Pharma Kremstal', 'Reinraum-Lüftung', '31.900 €', '9 Tage'],
  ['A-2026-121', 'Holzbau Ennstal', 'Absaugung Halle 2', '12.400 €', '3 Tage'],
  ['A-2026-123', 'Brauerei Mühlviertel', 'Kältesatz', '22.750 €', '2 Tage'],
];

export const SZENEN: Record<SceneId, Scene> = {
  vertrieb: {
    id: 'vertrieb',
    art: 'browser',
    app: 'CRM',
    adresse: 'crm.alpenblick.example/angebote',
    modus: 'sandbox',
    schritte: [
      {
        text: 'Öffnet die offenen Angebote im CRM',
        dauer: 4,
        cursor: [30, 30],
        ansicht: {
          typ: 'tabelle',
          titel: 'Offene Angebote',
          spalten: ['Nr.', 'Kunde', 'Projekt', 'Wert', 'offen seit'],
          zeilen: ANGEBOTE,
        },
      },
      {
        text: 'Filtert: älter als 7 Tage',
        dauer: 4,
        cursor: [82, 16],
        ansicht: {
          typ: 'tabelle',
          titel: 'Offene Angebote',
          spalten: ['Nr.', 'Kunde', 'Projekt', 'Wert', 'offen seit'],
          zeilen: ANGEBOTE,
          markiert: [0, 1],
          filter: 'offen > 7 Tage',
        },
      },
      {
        text: 'Liest die Historie von Polarwerk',
        dauer: 5,
        cursor: [40, 48],
        ansicht: {
          typ: 'formular',
          titel: 'Polarwerk AG · A-2026-114',
          felder: [
            { label: 'Ansprechperson', wert: 'Ing. Katrin Hofer' },
            {
              label: 'Letzter Kontakt',
              wert: '06.11. – Rückfrage zur Lieferzeit',
            },
            { label: 'Wunsch', wert: '8 % Nachlass bei Auftrag bis 30.11.' },
          ],
        },
      },
      {
        text: 'Schreibt die Nachfass-Mail',
        dauer: 8,
        cursor: [50, 70],
        tippen: true,
        ansicht: {
          typ: 'mail',
          an: 'katrin.hofer@polarwerk.example',
          betreff: 'Ihr Angebot A-2026-114 – Kühlanlage Graz',
          text: 'Sehr geehrte Frau Hofer,\nvielen Dank für Ihre Rückfrage. Die Lieferzeit bestätigen wir mit 6 Wochen. Bei Auftrag bis 30.11. gewähren wir 8 % Nachlass.\nFreundliche Grüße',
        },
      },
      {
        text: 'Wartet auf Freigabe: 8 % Nachlass liegt über der 5-%-Grenze',
        dauer: 6,
        cursor: [84, 90],
        freigabe: 'Mail an Polarwerk mit 8 % Nachlass senden (Grenze 5 %)',
        ansicht: {
          typ: 'mail',
          an: 'katrin.hofer@polarwerk.example',
          betreff: 'Ihr Angebot A-2026-114 – Kühlanlage Graz',
          text: 'Sehr geehrte Frau Hofer,\nvielen Dank für Ihre Rückfrage. Die Lieferzeit bestätigen wir mit 6 Wochen. Bei Auftrag bis 30.11. gewähren wir 8 % Nachlass.\nFreundliche Grüße',
        },
      },
      {
        text: 'Mail gesendet, Wiedervorlage in 3 Tagen',
        dauer: 4,
        cursor: [70, 30],
        ansicht: {
          typ: 'tabelle',
          titel: 'Offene Angebote',
          spalten: ['Nr.', 'Kunde', 'Projekt', 'Wert', 'offen seit'],
          zeilen: [
            [
              'A-2026-114',
              'Polarwerk AG',
              'nachgefasst ✓',
              '48.200 €',
              'Wiedervorlage 21.11.',
            ],
            ...ANGEBOTE.slice(1),
          ],
          markiert: [0],
        },
      },
    ],
  },
  service: {
    id: 'service',
    art: 'browser',
    app: 'Service-Portal',
    adresse: 'service.alpenblick.example/tickets',
    modus: 'lokal',
    schritte: [
      {
        text: 'Sortiert neue Anfragen',
        dauer: 5,
        cursor: [25, 34],
        ansicht: {
          typ: 'tabelle',
          titel: 'Neue Tickets',
          spalten: ['#', 'Kunde', 'Betreff', 'Dringlichkeit'],
          zeilen: [
            ['4711', 'Holzbau Ennstal', 'Absaugung läuft laut', '?'],
            ['4712', 'Brauerei Mühlviertel', 'Rechnungskopie', '?'],
            ['4713', 'Polarwerk AG', 'Störung Kältesatz', '?'],
          ],
        },
      },
      {
        text: 'Erkennt eine Störung: Polarwerk dringend',
        dauer: 4,
        cursor: [80, 62],
        ansicht: {
          typ: 'tabelle',
          titel: 'Neue Tickets',
          spalten: ['#', 'Kunde', 'Betreff', 'Dringlichkeit'],
          zeilen: [
            ['4711', 'Holzbau Ennstal', 'Absaugung läuft laut', 'mittel'],
            ['4712', 'Brauerei Mühlviertel', 'Rechnungskopie', 'niedrig'],
            ['4713', 'Polarwerk AG', 'Störung Kältesatz', 'hoch'],
          ],
          markiert: [2],
        },
      },
      {
        text: 'Weist das Ticket der Technik zu',
        dauer: 5,
        cursor: [60, 66],
        tippen: true,
        ansicht: {
          typ: 'formular',
          titel: 'Ticket 4713 · Polarwerk AG',
          felder: [
            { label: 'Zuständig', wert: 'Technik – Bereitschaft' },
            { label: 'Rückruf bis', wert: 'heute 15:00' },
            {
              label: 'Notiz',
              wert: 'Kältesatz meldet Hochdruckstörung, Kunde wartet.',
            },
          ],
          aktiv: 2,
          knopf: 'Zuweisen',
        },
      },
      {
        text: 'Antwortet dem Kunden',
        dauer: 7,
        cursor: [50, 72],
        tippen: true,
        ansicht: {
          typ: 'mail',
          an: 'service@polarwerk.example',
          betreff: 'Ticket 4713 – Störung Kältesatz',
          text: 'Guten Tag,\nwir haben Ihre Meldung erhalten. Unsere Technik ruft Sie bis 15:00 zurück.\nIhr Service-Team',
        },
      },
    ],
  },
  buchhaltung: {
    id: 'buchhaltung',
    art: 'desktop',
    app: 'Excel',
    adresse: 'Offene Posten November.xlsx – Excel',
    modus: 'sandbox',
    schritte: [
      {
        text: 'Öffnet die offenen Posten',
        dauer: 4,
        cursor: [20, 30],
        ansicht: {
          typ: 'kalkulation',
          titel: 'Offene Posten',
          spalten: ['Rechnung', 'Kunde', 'Betrag', 'fällig', 'Status'],
          zeilen: [
            ['R-8812', 'Holzbau Ennstal', '4.180,00', '02.11.', ''],
            ['R-8820', 'Brauerei Mühlviertel', '1.240,50', '10.11.', ''],
            ['R-8831', 'Pharma Kremstal', '9.600,00', '25.11.', ''],
          ],
        },
      },
      {
        text: 'Gleicht mit dem Kontoauszug ab',
        dauer: 6,
        cursor: [86, 38],
        ansicht: {
          typ: 'kalkulation',
          titel: 'Offene Posten',
          spalten: ['Rechnung', 'Kunde', 'Betrag', 'fällig', 'Status'],
          zeilen: [
            ['R-8812', 'Holzbau Ennstal', '4.180,00', '02.11.', 'überfällig'],
            [
              'R-8820',
              'Brauerei Mühlviertel',
              '1.240,50',
              '10.11.',
              'bezahlt ✓',
            ],
            ['R-8831', 'Pharma Kremstal', '9.600,00', '25.11.', 'offen'],
          ],
          aktiv: [0, 4],
        },
      },
      {
        text: 'Bereitet die Zahlungserinnerung vor',
        dauer: 7,
        cursor: [50, 72],
        tippen: true,
        ansicht: {
          typ: 'mail',
          an: 'buchhaltung@holzbau-ennstal.example',
          betreff: 'Zahlungserinnerung R-8812',
          text: 'Guten Tag,\nunsere Rechnung R-8812 über 4.180,00 € war am 02.11. fällig. Wir bitten um Überweisung bis 25.11.\nDanke!',
        },
      },
    ],
  },
  projekt: {
    id: 'projekt',
    art: 'browser',
    app: 'Projektplan',
    adresse: 'projekte.alpenblick.example/nordlicht',
    modus: 'sandbox',
    schritte: [
      {
        text: 'Liest die Meilensteine von Nordlicht',
        dauer: 5,
        cursor: [30, 40],
        ansicht: {
          typ: 'tabelle',
          titel: 'Projekt Nordlicht · Meilensteine',
          spalten: ['Meilenstein', 'Plan', 'Stand'],
          zeilen: [
            ['Konstruktion fertig', '08.11.', 'erledigt'],
            ['Material bestellt', '15.11.', 'verspätet'],
            ['Montage Linz', '02.12.', 'offen'],
          ],
          markiert: [1],
        },
      },
      {
        text: 'Schreibt den Wochenbericht',
        dauer: 8,
        cursor: [50, 60],
        tippen: true,
        ansicht: {
          typ: 'formular',
          titel: 'Wochenbericht KW 47',
          felder: [
            { label: 'Ampel', wert: 'gelb' },
            {
              label: 'Risiko',
              wert: 'Lieferverzug Schraubenhaus Kraus – Montage evtl. +3 Tage',
            },
          ],
          aktiv: 1,
          knopf: 'An Clara senden',
        },
      },
    ],
  },
  einkauf: {
    id: 'einkauf',
    art: 'browser',
    app: 'Lieferantenportal',
    adresse: 'portal.kettentechnik-moser.example/bestellungen',
    modus: 'sandbox',
    schritte: [
      {
        text: 'Prüft den Lieferstatus B-2026-0419',
        dauer: 5,
        cursor: [30, 36],
        ansicht: {
          typ: 'tabelle',
          titel: 'Bestellungen',
          spalten: ['Bestellung', 'Artikel', 'Liefertermin'],
          zeilen: [
            ['B-2026-0419', 'Energiekette 32 mm', '18.11. ✓'],
            ['B-2026-0423', 'Gleitlager 20 mm', 'unbestätigt'],
          ],
          markiert: [1],
        },
      },
      {
        text: 'Fragt den Termin für B-2026-0423 an',
        dauer: 7,
        cursor: [50, 70],
        tippen: true,
        ansicht: {
          typ: 'formular',
          titel: 'Anfrage zu B-2026-0423',
          felder: [
            {
              label: 'Frage',
              wert: 'Bitte bestätigen Sie den Liefertermin – wir brauchen die Ware bis 28.11.',
            },
          ],
          aktiv: 0,
          knopf: 'Senden',
        },
      },
    ],
  },
  wissen: {
    id: 'wissen',
    art: 'browser',
    app: '2nd Brain',
    adresse: 'brain.alpenblick.example',
    modus: 'sandbox',
    schritte: [
      {
        text: 'Sucht nach Dubletten zu „Kältesatz“',
        dauer: 5,
        cursor: [40, 22],
        ansicht: {
          typ: 'suche',
          frage: 'Kältesatz Wartung',
          treffer: [
            { titel: 'Wartung Kältesatz KS-40', quelle: 'instandhaltung/' },
            {
              titel: 'Kältesatz KS-40 – Wartungsplan',
              quelle: 'projekte/nordlicht/',
            },
            { titel: 'Störungen 2026', quelle: 'instandhaltung/' },
          ],
        },
      },
      {
        text: 'Findet zwei Notizen zum selben Thema',
        dauer: 5,
        cursor: [40, 46],
        ansicht: {
          typ: 'suche',
          frage: 'Kältesatz Wartung',
          treffer: [
            { titel: 'Wartung Kältesatz KS-40', quelle: 'instandhaltung/' },
            {
              titel: 'Kältesatz KS-40 – Wartungsplan',
              quelle: 'projekte/nordlicht/',
            },
            { titel: 'Störungen 2026', quelle: 'instandhaltung/' },
          ],
          markiert: 1,
        },
      },
      {
        text: 'Schlägt das Zusammenführen vor (geht zur Wissens-Freigabe)',
        dauer: 6,
        cursor: [70, 80],
        tippen: true,
        ansicht: {
          typ: 'formular',
          titel: 'Vorschlag fürs Brain',
          felder: [
            { label: 'Art', wert: 'Dublette zusammenführen' },
            {
              label: 'Begründung',
              wert: 'Beide Notizen beschreiben den Wartungsplan KS-40.',
            },
          ],
          aktiv: 1,
          knopf: 'Zur Freigabe',
        },
      },
    ],
  },
  hr: {
    id: 'hr',
    art: 'desktop',
    app: 'Word',
    adresse: 'Onboarding-Mappe Jänner.docx – Word',
    modus: 'sandbox',
    schritte: [
      {
        text: 'Aktualisiert die Onboarding-Mappe',
        dauer: 8,
        cursor: [45, 50],
        tippen: true,
        ansicht: {
          typ: 'formular',
          titel: 'Onboarding-Mappe',
          felder: [
            {
              label: 'Erster Tag',
              wert: 'Schlüssel, Laptop, Assistent-Zugang über Pocket ID',
            },
            { label: 'Neu', wert: 'Kurzvideo Arbeitsplatz & Team-Leiste' },
          ],
          aktiv: 1,
        },
      },
    ],
  },
  ceo: {
    id: 'ceo',
    art: 'browser',
    app: 'Lagebild',
    adresse: 'assistent.alpenblick.example/ziele',
    modus: 'sandbox',
    schritte: [
      {
        text: 'Prüft die Wochenziele',
        dauer: 6,
        cursor: [35, 40],
        ansicht: {
          typ: 'tabelle',
          titel: 'Ziele November',
          spalten: ['Ziel', 'Stand'],
          zeilen: [
            ['Angebote in 48 h beantworten', '83 %'],
            ['Offene Posten < 30 Tage', '91 %'],
            ['Wissen dokumentiert', '64 %'],
          ],
          markiert: [2],
        },
      },
      {
        text: 'Verteilt eine Aufgabe an den Wissens-Agenten',
        dauer: 6,
        cursor: [60, 70],
        tippen: true,
        ansicht: {
          typ: 'formular',
          titel: 'Neue Aufgabe',
          felder: [
            { label: 'An', wert: 'Wissens-Agent' },
            {
              label: 'Aufgabe',
              wert: 'Fehlende Notizen zur Instandhaltung sammeln',
            },
          ],
          aktiv: 1,
          knopf: 'Zuweisen',
        },
      },
    ],
  },
  allgemein: {
    id: 'allgemein',
    art: 'browser',
    app: 'Recherche',
    adresse: 'suche.example',
    modus: 'sandbox',
    schritte: [
      {
        text: 'Recherchiert für die Aufgabe',
        dauer: 6,
        cursor: [40, 22],
        ansicht: {
          typ: 'suche',
          frage: 'Förderung Energieeffizienz Betriebe Oberösterreich',
          treffer: [
            {
              titel: 'Förderprogramm Energieeffizienz 2026',
              quelle: 'land-ooe.example',
            },
            { titel: 'Checkliste Antrag', quelle: 'wko.example' },
          ],
          markiert: 0,
        },
      },
      {
        text: 'Fasst die Ergebnisse zusammen',
        dauer: 7,
        cursor: [50, 66],
        tippen: true,
        ansicht: {
          typ: 'formular',
          titel: 'Zusammenfassung',
          felder: [
            {
              label: 'Ergebnis',
              wert: 'Antrag bis 31.12. möglich, Zuschuss bis 30 %.',
            },
          ],
          aktiv: 0,
          knopf: 'Speichern',
        },
      },
    ],
  },
};

type SceneId =
  | 'vertrieb'
  | 'service'
  | 'buchhaltung'
  | 'projekt'
  | 'einkauf'
  | 'wissen'
  | 'hr'
  | 'ceo'
  | 'allgemein';

const RULES: [RegExp, SceneId][] = [
  [/vertrieb|verkauf/, 'vertrieb'],
  [/service/, 'service'],
  [/buchhalt|finanz/, 'buchhaltung'],
  [/projekt/, 'projekt'],
  [/einkauf/, 'einkauf'],
  [/wissen/, 'wissen'],
  [/hr|personal/, 'hr'],
];

/**
 * The scene that fits an agent: by its template first (what it does), then
 * by team and name, else a general research scene. `vorlage` and `team` come
 * from the agent's workspace metadata.
 */
export function sceneFor(agent: {
  role?: string | null;
  name: string;
  vorlage?: string;
  team?: string;
}): Scene {
  const scene = pickScene(agent);
  // The scenes name their web addresses on the default company's domain.
  return {
    ...scene,
    adresse: scene.adresse.replace(ALPENBLICK_DOMAIN, DEMO_DOMAIN),
  };
}

function pickScene(agent: {
  role?: string | null;
  name: string;
  vorlage?: string;
  team?: string;
}): Scene {
  if (agent.role === 'ceo') return SZENEN.ceo;
  for (const text of [
    agent.vorlage ?? '',
    [agent.team ?? '', agent.name].join(' '),
  ]) {
    const lower = text.toLowerCase();
    const rule = RULES.find(([pattern]) => pattern.test(lower));
    if (rule) return SZENEN[rule[1]];
  }
  return SZENEN.allgemein;
}

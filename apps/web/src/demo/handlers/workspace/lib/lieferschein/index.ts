/**
 * Use case delivery note: photo or example → the assistant reads supplier,
 * number, order and positions → match against the open purchase order →
 * a person checks and corrects → books the goods receipt. Deviations make an
 * inquiry to the supplier. The ERP is a stand-in: demo orders in memory.
 * The demo has no vision model, so a photo asks for entry by hand.
 */
import {
  type DeliveryNote,
  inquiryText,
  matchNote,
  type NoteExample,
  type NoteHead,
  type PurchaseOrder,
} from '@app/features/workspace-shell/components/work/model/delivery-notes';
import { newId } from '../id';
import { readJson, updateJson } from '../store';
import krausUrl from './kraus.svg?url';
import moserUrl from './moser.svg?url';

const KEY = 'lieferscheine';
const now = () => new Date().toISOString();

type Stored = { liste: DeliveryNote[] };
const EMPTY: Stored = { liste: [] };

/** Open purchase orders in the ERP (demo). */
export const BESTELLUNGEN: PurchaseOrder[] = [
  {
    nummer: 'B-2026-0412',
    lieferant: 'Schraubenhaus Kraus GmbH',
    datum: '2026-11-09',
    projekt: 'Nordlicht',
    positionen: [
      {
        artikel: 'SK-M8-40',
        bezeichnung: 'Sechskantschraube M8×40 verzinkt',
        menge: 500,
        einheit: 'Stk',
      },
      {
        artikel: 'US-M8-125',
        bezeichnung: 'Unterlegscheibe DIN 125 M8',
        menge: 500,
        einheit: 'Stk',
      },
      {
        artikel: 'KB-200-36',
        bezeichnung: 'Kabelbinder 200×3,6 schwarz',
        menge: 1000,
        einheit: 'Stk',
      },
      {
        artikel: 'GS-50-M',
        bezeichnung: 'Gewindesicherung mittelfest 50 ml',
        menge: 6,
        einheit: 'Fl',
      },
    ],
  },
  {
    nummer: 'B-2026-0419',
    lieferant: 'Kettentechnik Moser KG',
    datum: '2026-11-11',
    projekt: 'Nordlicht',
    positionen: [
      {
        artikel: 'EK-32-075',
        bezeichnung: 'Energiekette 32 mm, Meterware',
        menge: 12,
        einheit: 'm',
      },
      {
        artikel: 'GL-16-B',
        bezeichnung: 'Kunststoff-Gleitlager mit Bund 16 mm',
        menge: 40,
        einheit: 'Stk',
      },
      {
        artikel: 'LT-4X10',
        bezeichnung: 'Schleppkettenleitung 4×1,0',
        menge: 25,
        einheit: 'm',
      },
    ],
  },
];

/** Example notes (picture + what the assistant reads on it). */
export const BEISPIELE: (NoteExample & { daten: NoteHead })[] = [
  {
    id: 'kraus',
    titel: 'Schraubenhaus Kraus – Kleinteile',
    bild: krausUrl,
    daten: {
      lieferant: 'Schraubenhaus Kraus GmbH',
      nummer: 'LS 2026-4471',
      datum: '2026-11-18',
      bestellnummer: 'B-2026-0412',
      positionen: [
        {
          artikel: 'SK-M8-40',
          bezeichnung: 'Sechskantschraube M8×40 verzinkt',
          menge: 500,
          einheit: 'Stk',
        },
        {
          artikel: 'US-M8-125',
          bezeichnung: 'Unterlegscheibe DIN 125 M8',
          menge: 400,
          einheit: 'Stk',
        },
        {
          artikel: 'KB-200-36',
          bezeichnung: 'Kabelbinder 200×3,6 schwarz',
          menge: 1000,
          einheit: 'Stk',
        },
      ],
    },
  },
  {
    id: 'moser',
    titel: 'Kettentechnik Moser – Energiekette',
    bild: moserUrl,
    daten: {
      lieferant: 'Kettentechnik Moser KG',
      nummer: 'LF-118230',
      datum: '2026-11-18',
      bestellnummer: 'B-2026-0419',
      positionen: [
        {
          artikel: 'EK-32-075',
          bezeichnung: 'Energiekette 32 mm, Meterware',
          menge: 12,
          einheit: 'm',
        },
        {
          artikel: 'GL-16-B',
          bezeichnung: 'Kunststoff-Gleitlager mit Bund 16 mm',
          menge: 40,
          einheit: 'Stk',
        },
        {
          artikel: 'LT-4X10',
          bezeichnung: 'Schleppkettenleitung 4×1,0',
          menge: 25,
          einheit: 'm',
        },
        {
          artikel: 'EK-32-AS',
          bezeichnung: 'Anschlussteile-Set 32 mm',
          menge: 2,
          einheit: 'Set',
        },
      ],
    },
  },
];

export function lieferscheine(): DeliveryNote[] {
  return readJson<Stored>(KEY, EMPTY).liste;
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Cleans input (from an example or the form). */
export function saeubern(raw: Record<string, unknown>): NoteHead {
  const positions = (Array.isArray(raw.positionen) ? raw.positionen : [])
    .slice(0, 60)
    .map((entry: unknown) => {
      const position = (entry ?? {}) as Record<string, unknown>;
      const amount = Number(String(position.menge ?? '').replace(',', '.'));
      return {
        artikel: text(position.artikel, 40),
        bezeichnung: text(position.bezeichnung, 120),
        menge:
          Number.isFinite(amount) && amount >= 0
            ? Math.round(amount * 1000) / 1000
            : 0,
        einheit: text(position.einheit, 10) || 'Stk',
      };
    })
    .filter((position) => position.artikel || position.bezeichnung);
  const date = text(raw.datum, 10);
  return {
    lieferant: text(raw.lieferant, 80),
    nummer: text(raw.nummer, 40),
    datum: /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? date
      : new Date().toISOString().slice(0, 10),
    bestellnummer: text(raw.bestellnummer, 30),
    positionen: positions,
  };
}

export function anlegen(
  person: { name: string },
  data: NoteHead,
  origin: Pick<DeliveryNote, 'quelle' | 'gelesenVon' | 'bild'>
): DeliveryNote {
  const note: DeliveryNote = {
    id: newId('ls_'),
    ...data,
    ...origin,
    status: 'erfasst',
    erfasst: { wer: person.name, wann: now() },
  };
  updateJson<Stored>(KEY, EMPTY, (state) => {
    state.liste.unshift(note);
    state.liste = state.liste.slice(0, 50);
    return state;
  });
  return note;
}

export function aendern(
  id: string,
  change: (note: DeliveryNote) => void
): DeliveryNote {
  let out: DeliveryNote | undefined;
  updateJson<Stored>(KEY, EMPTY, (state) => {
    const note = state.liste.find((entry) => entry.id === id);
    if (!note) throw new Error('Lieferschein nicht gefunden');
    change(note);
    out = note;
    return state;
  });
  if (!out) throw new Error('Lieferschein nicht gefunden');
  return out;
}

export function abgleich(note: {
  bestellnummer: string;
  positionen: DeliveryNote['positionen'];
}) {
  return matchNote(note, BESTELLUNGEN);
}

/** Books the goods receipt (ERP stand-in: a status change with a record). */
export function buchen(person: { name: string }, id: string): DeliveryNote {
  return aendern(id, (note) => {
    if (note.status !== 'erfasst')
      throw new Error('Schon gebucht – ein zweites Mal geht nicht.');
    if (!note.positionen.length)
      throw new Error('Keine Positionen – bitte zuerst ergänzen.');
    const result = abgleich(note);
    if (!result.bestellung)
      throw new Error(
        'Keine passende Bestellung gefunden – bitte Bestellnummer prüfen.'
      );
    // Booked is what really arrived; deviations add an inquiry draft.
    note.gebucht = {
      wer: person.name,
      wann: now(),
      teilweise: result.abweichungen > 0,
    };
    if (result.abweichungen > 0) {
      note.status = 'rueckfrage';
      note.rueckfrage = {
        wer: person.name,
        wann: now(),
        text: inquiryText(note, BESTELLUNGEN),
      };
    } else {
      note.status = 'gebucht';
    }
  });
}

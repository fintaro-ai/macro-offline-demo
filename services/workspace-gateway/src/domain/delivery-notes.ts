/**
 * Delivery notes: enter a note (by hand; a photo needs a vision model),
 * match it against the open purchase order with the shell's own rule
 * (`components/work/model/delivery-notes.ts`, imported) and book the goods
 * receipt. Ported from the demo backend (`lib/lieferschein/index.ts`).
 *
 * The ERP is not connected (spec question 13): open purchase orders are
 * read from the tenant store (`lieferscheine-bestellungen`, seeded by an
 * admin), and booking records the receipt here only. There are no example
 * notes outside the demo.
 */
import {
  type DeliveryNote,
  type DeliveryNotesState,
  inquiryText,
  matchNote,
  type NoteHead,
  type PurchaseOrder,
} from '../../../../apps/web/src/features/workspace-shell/components/work/model/delivery-notes';
import { badRequest } from '../errors';
import type { TenantStore } from '../store/json-store';

const NOTES_KEY = 'lieferscheine';
export const ORDERS_KEY = 'lieferscheine-bestellungen';
const MAX_NOTES = 50;

type Stored = { liste: DeliveryNote[] };
const EMPTY: Stored = { liste: [] };

export function purchaseOrders(store: TenantStore): PurchaseOrder[] {
  return store.read<PurchaseOrder[]>(ORDERS_KEY, []);
}

/** What `GET /lieferscheine` answers; `neu` names a note just created. */
export function notesState(
  store: TenantStore,
  neu?: string
): DeliveryNotesState {
  const bestellungen = purchaseOrders(store);
  return {
    liste: store.read<Stored>(NOTES_KEY, EMPTY).liste.map((note) => ({
      ...note,
      abgleich: matchNote(note, bestellungen),
    })),
    bestellungen,
    beispiele: [],
    kiLesen: false,
    ...(neu ? { neu } : {}),
  };
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Cleans a note head from the form: trims, caps lengths, drops empty rows. */
export function clean(raw: Record<string, unknown>, today: Date): NoteHead {
  const positionen = (Array.isArray(raw.positionen) ? raw.positionen : [])
    .slice(0, 60)
    .map((entry: unknown) => {
      const position =
        typeof entry === 'object' && entry !== null
          ? Object.fromEntries(Object.entries(entry))
          : {};
      const menge = Number(String(position.menge ?? '').replace(',', '.'));
      return {
        artikel: text(position.artikel, 40),
        bezeichnung: text(position.bezeichnung, 120),
        menge:
          Number.isFinite(menge) && menge >= 0
            ? Math.round(menge * 1000) / 1000
            : 0,
        einheit: text(position.einheit, 10) || 'Stk',
      };
    })
    .filter((position) => position.artikel || position.bezeichnung);

  const datum = text(raw.datum, 10);
  return {
    lieferant: text(raw.lieferant, 80),
    nummer: text(raw.nummer, 40),
    datum: /^\d{4}-\d{2}-\d{2}$/.test(datum)
      ? datum
      : today.toISOString().slice(0, 10),
    bestellnummer: text(raw.bestellnummer, 30),
    positionen,
  };
}

export function createNote(
  store: TenantStore,
  wer: string,
  head: NoteHead,
  now: Date
): DeliveryNote {
  const note: DeliveryNote = {
    id: `ls_${crypto.randomUUID()}`,
    ...head,
    quelle: 'foto',
    gelesenVon: 'hand',
    status: 'erfasst',
    erfasst: { wer, wann: now.toISOString() },
  };
  store.update<Stored>(NOTES_KEY, EMPTY, (state) => ({
    liste: [note, ...state.liste].slice(0, MAX_NOTES),
  }));
  return note;
}

function changeNote(
  store: TenantStore,
  id: string,
  change: (note: DeliveryNote) => void
): void {
  store.update<Stored>(NOTES_KEY, EMPTY, (state) => {
    const note = state.liste.find((entry) => entry.id === id);
    if (!note) throw badRequest('Lieferschein nicht gefunden');
    change(note);
    return state;
  });
}

export function correctNote(store: TenantStore, id: string, head: NoteHead) {
  changeNote(store, id, (note) => {
    if (note.status !== 'erfasst') {
      throw badRequest('Schon gebucht – Änderungen nur noch im ERP.');
    }
    Object.assign(note, head);
  });
}

/** Books the goods receipt; deviations add an inquiry to the supplier. */
export function bookNote(
  store: TenantStore,
  id: string,
  wer: string,
  now: Date
) {
  const bestellungen = purchaseOrders(store);
  changeNote(store, id, (note) => {
    if (note.status !== 'erfasst') {
      throw badRequest('Schon gebucht – ein zweites Mal geht nicht.');
    }
    if (!note.positionen.length) {
      throw badRequest('Keine Positionen – bitte zuerst ergänzen.');
    }
    const result = matchNote(note, bestellungen);
    if (!result.bestellung) {
      throw badRequest(
        'Keine passende Bestellung gefunden – bitte Bestellnummer prüfen.'
      );
    }

    const wann = now.toISOString();
    note.gebucht = { wer, wann, teilweise: result.abweichungen > 0 };
    if (result.abweichungen > 0) {
      note.status = 'rueckfrage';
      note.rueckfrage = { wer, wann, text: inquiryText(note, bestellungen) };
    } else {
      note.status = 'gebucht';
    }
  });
}

/**
 * Delivery notes: matching a note against its purchase order. Pure, so the
 * page shows the match live while a person corrects the note, and the
 * backend books with the same rules. Data stays German demo content.
 */
import { match } from 'ts-pattern';

export interface NotePosition {
  artikel: string;
  bezeichnung: string;
  menge: number;
  einheit: string;
}

export interface PurchaseOrder {
  nummer: string;
  lieferant: string;
  datum: string;
  projekt?: string;
  positionen: NotePosition[];
}

export type Deviation =
  | 'ok'
  | 'zu-wenig'
  | 'zu-viel'
  | 'nicht-bestellt'
  | 'fehlt';

export interface MatchRow {
  artikel: string;
  bezeichnung: string;
  einheit: string;
  bestellt: number;
  geliefert: number;
  art: Deviation;
}

export interface NoteMatch {
  bestellung?: PurchaseOrder;
  zeilen: MatchRow[];
  abweichungen: number;
}

export type NoteStatus = 'erfasst' | 'gebucht' | 'rueckfrage';

export interface DeliveryNote {
  id: string;
  lieferant: string;
  nummer: string;
  datum: string;
  bestellnummer: string;
  positionen: NotePosition[];
  quelle: 'beispiel' | 'foto';
  /** Public URL of the example's picture; uploaded photos are not kept. */
  bild?: string;
  gelesenVon: 'ki' | 'beispiel' | 'hand';
  status: NoteStatus;
  erfasst: { wer: string; wann: string };
  gebucht?: { wer: string; wann: string; teilweise: boolean };
  rueckfrage?: { wer: string; wann: string; text: string };
}

export type NoteHead = Pick<
  DeliveryNote,
  'lieferant' | 'nummer' | 'datum' | 'bestellnummer' | 'positionen'
>;

export interface NoteExample {
  id: string;
  titel: string;
  bild: string;
}

/** `GET /workspace/lieferscheine` and the answer to every action. */
export interface DeliveryNotesState {
  liste: (DeliveryNote & { abgleich: NoteMatch })[];
  bestellungen: PurchaseOrder[];
  beispiele: NoteExample[];
  /** Reading photos needs a vision model; the demo has none. */
  kiLesen?: boolean;
  neu?: string;
}

const normalize = (value: string) =>
  value.replace(/[\s.\-_/]/g, '').toLowerCase();

export function orderFor(
  number: string,
  orders: readonly PurchaseOrder[]
): PurchaseOrder | undefined {
  const key = normalize(number);
  return key
    ? orders.find((order) => normalize(order.nummer) === key)
    : undefined;
}

/** Per article: what was ordered, what was delivered. */
export function matchNote(
  note: { bestellnummer: string; positionen: readonly NotePosition[] },
  orders: readonly PurchaseOrder[]
): NoteMatch {
  const order = orderFor(note.bestellnummer, orders);
  const rows: MatchRow[] = [];
  const seen: string[] = [];
  for (const position of note.positionen) {
    const ordered = order?.positionen.find(
      (line) => normalize(line.artikel) === normalize(position.artikel)
    );
    if (ordered) seen.push(normalize(ordered.artikel));
    const orderedAmount = ordered?.menge ?? 0;
    const deviation: Deviation = !ordered
      ? 'nicht-bestellt'
      : position.menge < orderedAmount
        ? 'zu-wenig'
        : position.menge > orderedAmount
          ? 'zu-viel'
          : 'ok';
    rows.push({
      artikel: position.artikel,
      bezeichnung: ordered?.bezeichnung ?? position.bezeichnung,
      einheit: ordered?.einheit ?? position.einheit,
      bestellt: orderedAmount,
      geliefert: position.menge,
      art: deviation,
    });
  }
  for (const line of order?.positionen ?? []) {
    if (!seen.includes(normalize(line.artikel))) {
      rows.push({
        artikel: line.artikel,
        bezeichnung: line.bezeichnung,
        einheit: line.einheit,
        bestellt: line.menge,
        geliefert: 0,
        art: 'fehlt',
      });
    }
  }
  return {
    bestellung: order,
    zeilen: rows,
    abweichungen: rows.filter((row) => row.art !== 'ok').length,
  };
}

function inquiryLine(row: MatchRow): string {
  return match(row.art)
    .with(
      'fehlt',
      () =>
        `– ${row.bezeichnung} (${row.artikel}): bestellt ${row.bestellt} ${row.einheit}, nicht geliefert`
    )
    .with(
      'nicht-bestellt',
      () =>
        `– ${row.bezeichnung} (${row.artikel}): ${row.geliefert} ${row.einheit} geliefert, aber nicht bestellt`
    )
    .with(
      'zu-wenig',
      'zu-viel',
      'ok',
      () =>
        `– ${row.bezeichnung} (${row.artikel}): bestellt ${row.bestellt} ${row.einheit}, geliefert ${row.geliefert} ${row.einheit}`
    )
    .exhaustive();
}

/**
 * The inquiry to the supplier about the deviations. German, like the
 * original: it is a message to a (fictional) German-speaking supplier.
 */
export function inquiryText(
  note: {
    nummer: string;
    bestellnummer: string;
    positionen: readonly NotePosition[];
  },
  orders: readonly PurchaseOrder[]
): string {
  const result = matchNote(note, orders);
  const deviations = result.zeilen.filter((row) => row.art !== 'ok');
  return [
    'Guten Tag,',
    '',
    `zu Ihrem Lieferschein ${note.nummer} (unsere Bestellung ${note.bestellnummer}) haben wir folgende Abweichungen festgestellt:`,
    ...deviations.map(inquiryLine),
    '',
    inquiryQuestion(deviations),
    '',
    'Danke und freundliche Grüße',
  ].join('\n');
}

/** Asks only about what happened: goods missing, goods too many, or both. */
function inquiryQuestion(deviations: readonly MatchRow[]): string {
  const short = deviations.some(
    (row) => row.art === 'fehlt' || row.art === 'zu-wenig'
  );
  const extra = deviations.some(
    (row) => row.art === 'zu-viel' || row.art === 'nicht-bestellt'
  );
  const missing = 'ob die fehlende Ware nachgeliefert wird';
  const surplus = 'wie wir mit der Mehrlieferung verfahren sollen';
  if (short && extra)
    return `Bitte um kurze Rückmeldung, ${missing} und ${surplus}.`;
  if (extra) return `Bitte um kurze Rückmeldung, ${surplus}.`;
  return `Bitte um kurze Rückmeldung, ${missing}.`;
}

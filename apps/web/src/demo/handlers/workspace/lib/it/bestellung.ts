/**
 * The server order from the setup: its number, package and progress. In the
 * demo the IT moves it on step by step; in operation the steps would be
 * reported as they happen.
 */
import { ids } from '../../../../store/ids';
import { readJson, updateJson } from '../store';
import { bestellPrefix, type Kalkulation } from './preise';

export const SCHRITTE = [
  'bestellt',
  'vorbereitet',
  'ausgeliefert',
  'installiert',
  'eingeladen',
] as const;

export type SchrittId = (typeof SCHRITTE)[number];

export interface Bestellung {
  nummer: string;
  firma: string;
  kalkulation: Kalkulation;
  bestelltVon: string;
  status: SchrittId;
  verlauf: { schritt: SchrittId; wann: string; wer: string }[];
}

const KEY = 'bestellung';

export function bestellung(): Bestellung | null {
  return readJson<Bestellung | null>(KEY, null);
}

/** A four-digit number for the order, from a fresh id (not `Math.random`). */
function vierStellen(): string {
  const hex = ids.fresh().replace(/-/g, '').slice(-6);
  return String(1000 + (Number.parseInt(hex, 16) % 9000));
}

export function bestellen(
  firma: string,
  kalkulation: Kalkulation,
  wer: string,
  jetzt: Date
): Bestellung {
  const wann = jetzt.toISOString();
  const neu = updateJson<Bestellung | null>(KEY, null, (alt) => {
    // Already ordered? Keep number and history. While nothing is prepared the
    // new calculation applies; after that the order stays as it is.
    if (alt)
      return alt.status === 'bestellt' ? { ...alt, firma, kalkulation } : alt;
    return {
      nummer: `${bestellPrefix()}-${jetzt.getFullYear()}-${vierStellen()}`,
      firma,
      kalkulation,
      bestelltVon: wer,
      status: 'bestellt',
      verlauf: [{ schritt: 'bestellt', wann, wer }],
    };
  });
  return neu as Bestellung;
}

/** Demo: the next step. */
export function weiter(wer: string, jetzt: Date): Bestellung | null {
  return updateJson<Bestellung | null>(KEY, null, (b) => {
    if (!b) return b;
    const i = SCHRITTE.indexOf(b.status);
    const naechster = SCHRITTE[i + 1];
    if (naechster) {
      b.status = naechster;
      b.verlauf.push({ schritt: naechster, wann: jetzt.toISOString(), wer });
    }
    return b;
  });
}

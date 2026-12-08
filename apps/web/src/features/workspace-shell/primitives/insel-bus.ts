/**
 * Messages for the island, from anywhere in the app (confirmations such as
 * "Approved" or "Sent"). The island (`views/frame/insel.tsx`) listens and shows
 * them briefly.
 */
export type InselMeldung = {
  art: 'ok' | 'info' | 'fehler';
  titel: string;
  text?: string;
};

export const INSEL_EVENT = 'ws-insel';

export function inselMelden(m: InselMeldung) {
  window.dispatchEvent(
    new CustomEvent<InselMeldung>(INSEL_EVENT, { detail: m })
  );
}

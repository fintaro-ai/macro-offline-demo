/**
 * A note's title: its first sentence, at most 60 characters. A sentence ends
 * at a line break, at `!` or `?`, or at `.` or `:` followed by a space or the
 * end; a period right after a digit belongs to a date or number
 * ("vom 27.12.", "am 3. Jänner") and ends nothing.
 */
const SATZENDE = /\n|[!?]|(?<!\d)[.:](?=\s|$)/;

export function notizTitel(inhalt: string): string {
  const erster = (inhalt.split(SATZENDE)[0] ?? inhalt).trim();
  if (erster.length <= 60) return erster;
  return `${erster.slice(0, 60).replace(/[\s,;]+\S*$/, '')} …`;
}

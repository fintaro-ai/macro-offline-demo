/**
 * A note's title: its first sentence, at most 60 characters. A sentence ends
 * at a line break, at `!` or `?`, or at `.` or `:` followed by a space or the
 * end. A period right after a short number belongs to a date or an ordinal
 * ("vom 27.12.", "am 3. Jänner") and ends nothing; after a number of three
 * or more digits (a year) it ends the sentence when a capital follows
 * ("im März 2027. Bitte …").
 */
const SATZENDE = /\n|[!?]|(?<!\d)[.:](?=\s|$)|(?<=\d{3})\.(?=\s+[A-ZÄÖÜ])/;

export function notizTitel(inhalt: string): string {
  const erster = (inhalt.split(SATZENDE)[0] ?? inhalt).trim();
  if (erster.length <= 60) return erster;
  return `${erster.slice(0, 60).replace(/[\s,;]+\S*$/, '')} …`;
}

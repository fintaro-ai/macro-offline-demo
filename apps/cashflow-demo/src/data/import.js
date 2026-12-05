// Import of user-picked files (JSON Dataset, bare JSON Transaction[] or CSV).
// Pure: no DOM, no network, no wall-clock time. "today" is taken from the file
// (meta.today, or else the latest booked date), never from the system clock.

import { CATEGORIES, addDays, formatDate, formatEUR } from './model.js';

const FALLBACK_CATEGORY = 'buero';
const MAX_ERRORS = 20;
const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));
const CATEGORY_BY_NAME = new Map(CATEGORIES.map((c) => [c.label.toLowerCase(), c.id]));
const CATEGORY_LABEL = new Map(CATEGORIES.map((c) => [c.id, c.label]));
const OPENING_NAMES = new Set(['opening', 'eröffnung', 'eroeffnung', 'anfangssaldo', 'anfangsbestand', 'saldovortrag']);
const FALLBACK_LABEL = CATEGORY_LABEL.get(FALLBACK_CATEGORY);

const HEADER_ALIASES = {
  date: ['date', 'datum', 'buchungsdatum'],
  amount: ['amount', 'betrag', 'betrag (eur)', 'betrag in eur', 'betrag eur'],
  category: ['category', 'kategorie'],
  label: ['label', 'bezeichnung', 'beschreibung', 'text', 'verwendungszweck'],
  status: ['status'],
  counterparty: ['counterparty', 'gegenpartei', 'partner', 'empfänger'],
  id: ['id'],
  recurring: ['recurring', 'wiederkehrend', 'intervall'],
};
const HEADER_LOOKUP = new Map(
  Object.entries(HEADER_ALIASES).flatMap(([key, names]) => names.map((n) => [n, key])),
);

const STATUS_NAMES = { booked: 'booked', gebucht: 'booked', planned: 'planned', geplant: 'planned' };
const RECURRING_NAMES = {
  monthly: 'monthly', monatlich: 'monthly',
  quarterly: 'quarterly', quartalsweise: 'quarterly', 'vierteljährlich': 'quarterly', quartal: 'quarterly',
};

// ---------- value parsers ----------

function daysInMonth(y, m) {
  if (m === 2) return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(m) ? 30 : 31;
}

// 'YYYY-MM-DD' (optionally followed by a time, which is ignored) or 'TT.MM.JJJJ'.
// Returns the ISO date or null. No Date object is involved, so no time zone shift.
function parseDate(raw) {
  const s = text(raw);
  let y;
  let m;
  let d;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(s);
  if (match) {
    y = Number(match[1]); m = Number(match[2]); d = Number(match[3]);
  } else if ((match = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s))) {
    d = Number(match[1]); m = Number(match[2]); y = Number(match[3]);
  } else {
    return null;
  }
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// Thousands groups: a first group of 1–3 digits that does not start with '0'
// ('0.250' is never 250), followed by groups of exactly 3 digits.
function onlyThousands(groups) {
  return groups.length > 1 && /^[1-9]\d{0,2}$/.test(groups[0]) && groups.slice(1).every((g) => /^\d{3}$/.test(g));
}

function round2(n) {
  const c = Math.round(Math.abs(n) * 100 + 1e-6);
  return c === 0 ? 0 : (Math.sign(n) * c) / 100;
}

// True when n has non-zero digits below the cent (they would be rounded away).
function hasSubCent(n) {
  return Math.abs(Math.abs(n) * 100 - Math.round(Math.abs(n) * 100)) > 1e-6;
}

// German and international amount formats: '1.234,56', '1234,56', '-1.234,56',
// '1,234.56', '1234.5', '1.234' (= 1234: a dot followed by exactly three digits
// is German digit grouping), '€ 12,00', '(50,00)' and a trailing minus.
// Returns { value, note }: value is NaN when unparseable; note flags input the
// user should double-check:
//   'ambiguous' – one comma followed by exactly three digits ('2,500'). The
//                 contract makes the comma a decimal separator, so this reads
//                 2,50 €, but it may have been meant as 2.500 €.
//   'subcent'   – more than two non-zero decimals; the value is rounded to cents.
function parseAmountInfo(raw) {
  if (Number.isFinite(raw)) return { value: raw, note: hasSubCent(raw) ? 'subcent' : null }; // JSON number
  let s = text(raw).replace(/[\s  ']/g, '').replace(/€|eur/gi, '');
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  if (/^[-−–]/.test(s)) { negative = !negative; s = s.slice(1); } else if (s.startsWith('+')) s = s.slice(1);
  if (/[-−]$/.test(s)) { negative = !negative; s = s.slice(0, -1); }
  const bad = { value: NaN, note: null };
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return bad;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  let int;
  let frac = '';
  let ambiguous = false;
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? '.' : ',';
    const grp = dec === '.' ? ',' : '.';
    const parts = s.split(dec);
    if (parts.length !== 2 || parts[1].includes(grp)) return bad;
    const groups = parts[0].split(grp);
    if (!onlyThousands(groups)) return bad;
    int = groups.join('');
    frac = parts[1];
  } else if (lastComma >= 0) {
    const parts = s.split(',');
    if (parts.length === 2) {
      [int, frac] = parts;
      ambiguous = /^\d{3}$/.test(frac) && /^[1-9]\d{0,2}$/.test(int);
    } else if (onlyThousands(parts)) { int = parts.join(''); } else return bad;
  } else if (lastDot >= 0) {
    const parts = s.split('.');
    if (onlyThousands(parts)) { int = parts.join(''); } else if (parts.length === 2) { [int, frac] = parts; } else return bad;
  } else {
    int = s;
  }
  if (int === '') int = '0';
  if (!/^\d+$/.test(int) || !/^\d*$/.test(frac)) return bad;
  const n = Number(`${int}.${frac || '0'}`);
  const value = negative ? -n : n;
  if (ambiguous) return { value, note: 'ambiguous', alt: (negative ? -1 : 1) * Number(`${int}${frac}`) };
  return { value, note: /[1-9]/.test(frac.slice(2)) ? 'subcent' : null };
}

function parseAmount(raw) {
  return parseAmountInfo(raw).value;
}

// A plain JSON object (not an array, not null, not a primitive).
function isRecord(v) {
  return v !== null && v !== undefined && Object.getPrototypeOf(v) === Object.prototype;
}

function text(v) {
  if (v === undefined || v === null) return '';
  return String(v).trim();
}

function quote(v) {
  const s = text(v);
  return `„${s.length > 40 ? `${s.slice(0, 40)}…` : s}“`;
}

function fail(errors) {
  const list = errors.length > MAX_ERRORS
    ? [...errors.slice(0, MAX_ERRORS), `… und ${errors.length - MAX_ERRORS} weitere Fehler.`]
    : errors;
  return { ok: false, errors: list };
}

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

// ---------- row normalisation (shared by JSON and CSV) ----------

function createCollector() {
  return { errors: [], warnings: [], unknownCategories: new Map(), missingCategory: 0, rows: [], openings: [], amountNotes: { ambiguous: [], subcent: [] } };
}

// One aggregated warning per kind of questionable amount, with the first example.
function amountWarnings(col) {
  const { ambiguous, subcent } = col.amountNotes;
  // JSON numbers are shown with a decimal comma: '12.345' would read as 12345 in German.
  const shown = (raw) => (typeof raw === 'number' ? String(raw).replace('.', ',') : raw);
  const example = (n) => `${n.where}: ${quote(shown(n.raw))} → ${formatEUR(n.value)}`;
  if (ambiguous.length) {
    const head = ambiguous.length === 1
      ? `Mehrdeutiger Betrag (${example(ambiguous[0])})`
      : `${ambiguous.length} mehrdeutige Beträge, z. B. ${example(ambiguous[0])}`;
    const alt = ambiguous[0].alt;
    col.warnings.push(`${head}: Drei Ziffern nach dem Komma werden als Nachkommastellen gelesen. Sind ${formatEUR(alt)} gemeint, bitte „${alt}“ oder „${formatEUR(alt).replace(/\s*€$/, '')}“ schreiben.`);
  }
  if (subcent.length) {
    const head = subcent.length === 1
      ? `Betrag mit mehr als zwei Nachkommastellen auf Cent gerundet (${example(subcent[0])})`
      : `${subcent.length} Beträge mit mehr als zwei Nachkommastellen auf Cent gerundet, z. B. ${example(subcent[0])}`;
    col.warnings.push(`${head}.`);
  }
}

function normalizeRow(raw, where, col) {
  const dateText = text(raw.date);
  const date = parseDate(dateText);
  if (!dateText) col.errors.push(`${where}: Datum fehlt.`);
  else if (!date) col.errors.push(`${where}: Ungültiges Datum ${quote(dateText)} (erwartet JJJJ-MM-TT oder TT.MM.JJJJ).`);

  const amountMissing = raw.amount === undefined || raw.amount === null || text(raw.amount) === '';
  const parsed = amountMissing ? { value: NaN, note: null } : parseAmountInfo(raw.amount);
  const amount = parsed.value;
  if (amountMissing) col.errors.push(`${where}: Betrag fehlt.`);
  else if (!Number.isFinite(amount)) col.errors.push(`${where}: Ungültiger Betrag ${quote(raw.amount)} (Beispiele: 1234,56 · -1.234,56 · 1234.56).`);
  else if (parsed.note) col.amountNotes[parsed.note].push({ where, raw: raw.amount, value: round2(amount), alt: parsed.alt });

  const catText = text(raw.category);
  const catKey = catText.toLowerCase();
  if (OPENING_NAMES.has(catKey)) {
    if (date && Number.isFinite(amount)) col.openings.push({ date, amount: round2(amount) });
    return;
  }
  let category;
  if (CATEGORY_IDS.has(catKey)) category = catKey;
  else if (CATEGORY_BY_NAME.has(catKey)) category = CATEGORY_BY_NAME.get(catKey);
  else {
    category = FALLBACK_CATEGORY;
    if (catText) col.unknownCategories.set(catText, (col.unknownCategories.get(catText) || 0) + 1);
    else col.missingCategory += 1;
  }

  const statusText = text(raw.status);
  let status = null;
  if (statusText) {
    status = STATUS_NAMES[statusText.toLowerCase()] || null;
    if (!status) col.warnings.push(`${where}: Unbekannter Status ${quote(statusText)} (erlaubt: booked, planned) – wird aus dem Datum abgeleitet.`);
  }

  const recurringText = text(raw.recurring).toLowerCase();
  const recurring = RECURRING_NAMES[recurringText] || null;

  if (!date || !Number.isFinite(amount)) return;
  const label = text(raw.label) || text(raw.counterparty) || CATEGORY_LABEL.get(category);
  const tx = { id: text(raw.id), date, amount: round2(amount), category, label };
  const counterparty = text(raw.counterparty);
  if (counterparty) tx.counterparty = counterparty;
  tx.status = status;
  tx.recurring = recurring;
  col.rows.push(tx);
}

// Turns normalised rows into a Dataset that satisfies the data contract.
function finish(col, meta) {
  for (const [name, count] of col.unknownCategories) {
    col.warnings.push(`Unbekannte Kategorie ${quote(name)}${count > 1 ? ` (${count}×)` : ''} – als „${FALLBACK_LABEL}“ übernommen.`);
  }
  if (col.missingCategory) {
    col.warnings.push(`${plural(col.missingCategory, 'Buchung', 'Buchungen')} ohne Kategorie – als „${FALLBACK_LABEL}“ übernommen.`);
  }
  amountWarnings(col);
  if (col.errors.length) return fail(col.errors);
  const rows = col.rows;
  if (!rows.length) return fail(['Die Datei enthält keine Buchungen.']);

  const warnings = col.warnings;
  const errors = [];

  // today: meta.today, else the latest explicitly booked date, else derived from the data only.
  let today = null;
  if (meta && meta.today !== undefined && meta.today !== null && text(meta.today) !== '') {
    today = parseDate(text(meta.today));
    if (!today) errors.push(`meta.today: Ungültiges Datum ${quote(meta.today)} (erwartet JJJJ-MM-TT).`);
  }
  if (!today && !errors.length) {
    const booked = rows.filter((r) => r.status === 'booked').map((r) => r.date).sort();
    const planned = rows.filter((r) => r.status === 'planned').map((r) => r.date).sort();
    if (booked.length) today = booked[booked.length - 1];
    else if (planned.length) {
      const untagged = rows.filter((r) => !r.status && r.date < planned[0]).map((r) => r.date).sort();
      today = untagged.length ? untagged[untagged.length - 1] : addDays(planned[0], -1);
    } else today = rows.map((r) => r.date).sort().pop();
  }

  // Opening balance: JSON meta first, else rows with category "opening", else 0.
  let openingBalance = 0;
  let openingDate = null;
  let metaOpening = false;
  if (meta && meta.openingBalance !== undefined && meta.openingBalance !== null && text(meta.openingBalance) !== '') {
    const ob = parseAmount(meta.openingBalance);
    if (!Number.isFinite(ob)) errors.push(`meta.openingBalance: Ungültiger Betrag ${quote(meta.openingBalance)}.`);
    else { openingBalance = round2(ob); metaOpening = true; }
  }
  if (meta && meta.openingDate) {
    openingDate = parseDate(text(meta.openingDate));
    if (!openingDate) errors.push(`meta.openingDate: Ungültiges Datum ${quote(meta.openingDate)} (erwartet JJJJ-MM-TT).`);
  }
  if (errors.length) return fail(errors);
  if (col.openings.length) {
    if (metaOpening) {
      warnings.push('Eröffnungssaldo aus meta.openingBalance verwendet – Zeilen mit Kategorie „opening“ werden ignoriert.');
    } else {
      if (col.openings.length > 1) warnings.push(`${col.openings.length} Eröffnungssalden gefunden – sie werden addiert.`);
      openingBalance = round2(col.openings.reduce((s, o) => s + o.amount, 0));
      if (!openingDate) openingDate = col.openings.map((o) => o.date).sort()[0];
    }
  }
  if (!openingDate) openingDate = rows.map((r) => r.date).sort()[0];

  // Status: derive missing ones and repair contradictions to the contract.
  let movedToPlanned = 0;
  let overdue = 0;
  const tomorrow = addDays(today, 1);
  for (const r of rows) {
    if (!r.status) r.status = r.date <= today ? 'booked' : 'planned';
    else if (r.status === 'booked' && r.date > today) { r.status = 'planned'; movedToPlanned += 1; }
    else if (r.status === 'planned' && r.date <= today) { r.date = tomorrow; overdue += 1; }
  }
  if (movedToPlanned) {
    warnings.push(`${plural(movedToPlanned, 'Buchung', 'Buchungen')} mit Status „booked“ ${movedToPlanned === 1 ? 'liegt' : 'liegen'} nach dem Stichtag ${formatDate(today)} – als geplant übernommen.`);
  }
  if (overdue) {
    warnings.push(`${plural(overdue, 'geplante Buchung ist', 'geplante Buchungen sind')} überfällig – in die Planung ab ${formatDate(tomorrow)} verschoben.`);
  }
  const beforeOpening = rows.filter((r) => r.status === 'booked' && r.date < openingDate).length;
  if (beforeOpening) {
    warnings.push(`${plural(beforeOpening, 'Buchung liegt', 'Buchungen liegen')} vor dem Eröffnungsdatum ${formatDate(openingDate)} und ${beforeOpening === 1 ? 'zählt' : 'zählen'} nicht zum Kontostand.`);
  }

  // Unique ids.
  const seen = new Set();
  let duplicates = 0;
  rows.forEach((r, i) => {
    let id = r.id || `imp-${String(i + 1).padStart(4, '0')}`;
    if (seen.has(id)) {
      duplicates += 1;
      let n = 2;
      while (seen.has(`${id}-${n}`)) n += 1;
      id = `${id}-${n}`;
    }
    seen.add(id);
    r.id = id;
  });
  if (duplicates) warnings.push(`${plural(duplicates, 'doppelte ID wurde', 'doppelte IDs wurden')} eindeutig gemacht.`);

  if (meta && meta.currency && text(meta.currency).toUpperCase() !== 'EUR') {
    warnings.push(`Währung ${quote(meta.currency)} wird nicht umgerechnet – alle Beträge werden als EUR angezeigt.`);
  }

  const transactions = rows
    .map((tx, i) => ({ tx, i }))
    .sort((a, b) => (a.tx.date < b.tx.date ? -1 : a.tx.date > b.tx.date ? 1 : a.i - b.i))
    .map((r) => r.tx);

  return {
    ok: true,
    dataset: {
      meta: { source: 'local', currency: 'EUR', today, openingBalance, openingDate, label: 'Lokale Daten' },
      transactions,
    },
    warnings,
  };
}

// ---------- JSON ----------

function jsonErrorLocation(err, src) {
  const m = /position (\d+)/.exec(String(err && err.message));
  if (!m) return '';
  const pos = Number(m[1]);
  const before = src.slice(0, pos);
  const line = before.split('\n').length;
  const column = pos - before.lastIndexOf('\n');
  return ` (Fehler in Zeile ${line}, Spalte ${column})`;
}

function parseJson(src) {
  let data;
  try {
    data = JSON.parse(src);
  } catch (err) {
    return fail([`Die Datei ist kein gültiges JSON${jsonErrorLocation(err, src)}.`]);
  }
  let rows;
  let meta = null;
  if (Array.isArray(data)) rows = data;
  else if (isRecord(data) && Array.isArray(data.transactions)) {
    rows = data.transactions;
    if (data.meta !== undefined && data.meta !== null) {
      if (!isRecord(data.meta)) return fail(['„meta“ muss ein Objekt sein.']);
      meta = data.meta;
    }
  } else {
    return fail(['Unbekannte JSON-Struktur: erwartet wird ein Dataset mit „meta“ und „transactions“ oder eine Liste von Buchungen.']);
  }
  const col = createCollector();
  rows.forEach((raw, i) => {
    const where = `Buchung ${i + 1}`;
    if (!isRecord(raw)) {
      col.errors.push(`${where}: Eintrag ist kein Objekt.`);
      return;
    }
    normalizeRow(raw, where, col);
  });
  return finish(col, meta);
}

// ---------- CSV ----------

// A '"' opens a quoted field only as the first non-blank character of a cell;
// anywhere else (e.g. 'Monitor 27"') it is a literal character, as in lenient
// RFC 4180 readers. Otherwise one stray inch mark would swallow the next rows.
function opensQuote(cell) {
  return cell.trim() === '';
}

function detectSeparator(line) {
  const counts = { ';': 0, ',': 0, '\t': 0 };
  let inQuotes = false;
  let cell = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') i++;
        else inQuotes = false;
      }
    } else if (ch === '"' && opensQuote(cell)) {
      inQuotes = true;
    } else if (ch in counts) {
      counts[ch] += 1;
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (counts[';'] && counts[';'] >= counts[',']) return ';';
  if (counts[',']) return ',';
  if (counts['\t']) return '\t';
  return ',';
}

// RFC 4180-style splitter: quoted fields, "" escapes, line breaks inside quotes.
// A quote in the middle of an unquoted field is kept as a literal character.
// Rows whose quoted field runs across a line break and also contains the
// separator are reported (`suspicious`): that is what a forgotten closing
// quote looks like, and the caller warns instead of silently merging rows.
function splitCsv(src, sep) {
  const rows = [];
  const suspicious = [];
  let cells = [];
  let cell = '';
  let inQuotes = false;
  let line = 1;
  let rowLine = 1;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else {
          inQuotes = false;
          if (/[\r\n]/.test(cell) && cell.includes(sep) && !suspicious.includes(rowLine)) suspicious.push(rowLine);
        }
      } else {
        if (ch === '\n') line++;
        cell += ch;
      }
    } else if (ch === '"' && opensQuote(cell)) {
      inQuotes = true;
      cell = '';
    } else if (ch === sep) {
      cells.push(cell); cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      cells.push(cell);
      rows.push({ cells, line: rowLine });
      cells = []; cell = ''; line++; rowLine = line;
    } else {
      cell += ch;
    }
  }
  cells.push(cell);
  rows.push({ cells, line: rowLine });
  return { rows: rows.filter((r) => r.cells.some((c) => c.trim() !== '')), unclosedQuote: inQuotes, suspicious };
}

function parseCsv(src) {
  const firstLine = src.split(/\r?\n/).find((l) => l.trim() !== '') || '';
  const sep = detectSeparator(firstLine);
  const { rows, unclosedQuote, suspicious } = splitCsv(src, sep);
  if (unclosedQuote) return fail(['CSV-Datei ist fehlerhaft: ein Anführungszeichen wird nicht geschlossen.']);
  if (!rows.length) return fail(['Die Datei ist leer.']);
  const header = rows[0].cells.map((c) => HEADER_LOOKUP.get(c.trim().toLowerCase()) || null);
  const missing = ['date', 'amount'].filter((k) => !header.includes(k));
  if (missing.length) {
    return fail([
      `CSV-Kopfzeile unvollständig: ${missing.map((k) => `Spalte „${k}“`).join(' und ')} ${missing.length > 1 ? 'fehlen' : 'fehlt'}. Erwartet wird „date,amount,category,label,status“ (Trennzeichen „,“ oder „;“).`,
    ]);
  }
  const col = createCollector();
  for (const line of suspicious) {
    col.warnings.push(`Zeile ${line}: Ein Feld in Anführungszeichen reicht über mehrere Zeilen und enthält das Trennzeichen – bitte prüfen, ob ein schließendes Anführungszeichen fehlt (sonst fehlen Buchungen).`);
  }
  if (!header.includes('category')) col.warnings.push(`Spalte „category“ fehlt – alle Buchungen werden als „${FALLBACK_LABEL}“ übernommen.`);
  const amountIdx = header.indexOf('amount');
  for (const { cells: original, line } of rows.slice(1)) {
    const where = `Zeile ${line}`;
    let cells = original;
    if (cells.length === header.length + 1 && sep === ',' && /^[-+]?[\d.]+$/.test(cells[amountIdx].trim()) && /^\d{1,2}$/.test(cells[amountIdx + 1]?.trim() ?? '')) {
      // An unquoted decimal comma split the amount ("1234,56" with separator ",").
      cells = [...cells.slice(0, amountIdx), `${cells[amountIdx].trim()},${cells[amountIdx + 1].trim()}`, ...cells.slice(amountIdx + 2)];
      col.warnings.push(`${where}: Betrag mit Dezimalkomma ohne Anführungszeichen erkannt (${cells[amountIdx]}).`);
    }
    if (cells.length > header.length) {
      col.errors.push(`${where}: ${cells.length} Felder statt ${header.length} – Text mit Trennzeichen bitte in Anführungszeichen setzen.`);
      continue;
    }
    const raw = {};
    header.forEach((key, i) => {
      if (key && raw[key] === undefined) raw[key] = cells[i] ?? '';
    });
    normalizeRow(raw, where, col);
  }
  return finish(col, null);
}

// ---------- entry point ----------

export function parseDataset(text, filename = '') {
  const src = String(text ?? '').replace(/^\uFEFF/, '');
  if (!src.trim()) return fail(['Die Datei ist leer.']);
  const name = String(filename || '').toLowerCase();
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot + 1) : '';
  const looksJson = /^[[{]/.test(src.trimStart());
  if (ext === 'json') return parseJson(src);
  if (ext === 'csv') return parseCsv(src);
  if (looksJson) return parseJson(src);
  if (ext === '' || ext === 'txt') return parseCsv(src);
  return fail([`Unbekanntes Dateiformat „.${ext}“ \u2013 bitte eine .json- oder .csv-Datei wählen.`]);
}

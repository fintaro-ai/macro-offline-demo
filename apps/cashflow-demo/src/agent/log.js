// Agent log: the agent's hourly checks (08:00–18:00) and the end-of-day summary.
// Pure and deterministic: every sentence is derived from the dataset, and
// "today" comes from ds.meta.today, never from the clock.

import {
  CATEGORIES,
  SCENARIOS,
  RESERVE_EUR,
  addDays,
  daysBetween,
  monthKey,
  formatEUR,
  formatDate,
  balanceAt,
  forecastSeries,
  categoryBreakdown,
  kpis,
  kpiMonths,
  upcoming,
  alerts,
} from '../data/model.js';

const DEFAULT_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
const MONTH_LONG = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MONTH_SHORT = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const LARGE_OUTFLOW_EUR = 1000;
const TAX_CATEGORIES = new Set(['steuer', 'sv']);

// ---------- small text helpers ----------

function cents(n) {
  return Math.round(n * 100);
}

function sumAmounts(list) {
  return list.reduce((s, tx) => s + cents(tx.amount), 0) / 100;
}

function signed(n) {
  return n > 0 ? `+${formatEUR(n)}` : formatEUR(n);
}

// Number and noun joined by a no-break space, so a line never ends on the bare number.
function count(n, one, many) {
  return `${n}\u00A0${n === 1 ? one : many}`;
}

function percent(n) {
  return `${Math.round(n)}\u00A0%`;
}

function decimal1(n) {
  return n.toFixed(1).replace('.', ',');
}

function shiftMonth(ym, n) {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7)) - 1 + n;
  return `${y + Math.floor(m / 12)}-${String((((m % 12) + 12) % 12) + 1).padStart(2, '0')}`;
}

function monthLong(ym) {
  return MONTH_LONG[Number(ym.slice(5, 7)) - 1];
}

function monthShort(ym) {
  return MONTH_SHORT[Number(ym.slice(5, 7)) - 1];
}

// 'Nov' or 'Sep–Nov' for a list of 'YYYY-MM' keys (ascending).
function monthSpan(keys) {
  if (!keys.length) return '';
  if (keys.length === 1) return monthLong(keys[0]);
  return `${monthShort(keys[0])}–${monthShort(keys[keys.length - 1])}`;
}

function who(tx) {
  return tx.counterparty || tx.label;
}

function time(hour) {
  return `${String(hour).padStart(2, '0')}:00`;
}

// ---------- shared facts, computed once ----------

function collectFacts(ds) {
  const today = ds.meta.today;
  const txs = Array.isArray(ds.transactions) ? ds.transactions : [];
  // First day with data: months before it hold no bookings and are never
  // compared against (they would read as zero-spend months).
  let start = ds.meta.openingDate || null;
  if (!start) for (const tx of txs) if (tx.status === 'booked' && (!start || tx.date < start)) start = tx.date;
  const balance = balanceAt(ds, today);
  const k = kpis(ds);
  const scenarios = Object.keys(SCENARIOS).map((id) => {
    const points = forecastSeries(ds, id);
    let low = points[0];
    let breach = null;
    for (const p of points) {
      if (p.balance < low.balance) low = p;
      if (!breach && p.balance < RESERVE_EUR) breach = p;
    }
    return { id, label: SCENARIOS[id].label, points, low, breach, horizon: points[points.length - 1].date };
  });
  return {
    today,
    txs,
    start: start || today,
    balance,
    k,
    kMonths: kpiMonths(ds).map((m) => m.month),
    alerts: alerts(ds),
    upcoming30: upcoming(ds, { days: 30 }),
    scenarios,
    byId: Object.fromEntries(scenarios.map((s) => [s.id, s])),
  };
}

// ---------- hourly checks ----------

function balanceCheck(ds, f) {
  const newToday = f.txs.filter((tx) => tx.status === 'booked' && tx.date === f.today);
  let tail;
  if (!newToday.length) tail = 'keine neuen Buchungen seit gestern.';
  else if (newToday.length === 1) tail = `1\u00A0neue Buchung seit gestern (${newToday[0].label}, ${signed(newToday[0].amount)}).`;
  else tail = `${newToday.length}\u00A0neue Buchungen seit gestern, zusammen ${signed(sumAmounts(newToday))}.`;
  let level = 'ok';
  if (f.balance < 0) level = 'critical';
  else if (f.balance < RESERVE_EUR) level = 'warning';
  return { level, title: 'Kontostand-Prüfung', text: `Kontostand geprüft: ${formatEUR(f.balance)} – ${tail}` };
}

function invoiceWatch(ds, f) {
  const end = addDays(f.today, 30);
  const incoming = f.upcoming30.filter((tx) => tx.amount > 0);
  if (!incoming.length) {
    return {
      level: 'warning',
      title: 'Rechnungen im Blick',
      text: `Bis ${formatDate(end)} ist kein Zahlungseingang geplant – offene Rechnungen sollten nachgefasst werden.`,
    };
  }
  const invoices = incoming.filter((tx) => tx.category === 'kunden');
  const main = invoices.length ? invoices : incoming;
  const others = invoices.length ? incoming.filter((tx) => tx.category !== 'kunden') : [];
  const first = main[0];
  const what = invoices.length
    ? count(invoices.length, 'offene Kundenrechnung', 'offene Kundenrechnungen')
    : count(incoming.length, 'geplanter Zahlungseingang', 'geplante Zahlungseingänge');
  let text = main.length === 1
    ? `${what} bis ${formatDate(end)}: ${who(first)} am ${formatDate(first.date)} (${formatEUR(first.amount)}).`
    : `${what} über ${formatEUR(sumAmounts(main))} bis ${formatDate(end)}, als Nächstes ${who(first)} am ${formatDate(first.date)} (${formatEUR(first.amount)}).`;
  if (others.length) {
    text += ` Dazu ${count(others.length, 'weiterer Eingang', 'weitere Eingänge')} über ${formatEUR(sumAmounts(others))}.`;
  }
  return { level: 'info', title: 'Rechnungen im Blick', text };
}

function outflowWatch(ds, f) {
  const large = f.upcoming30.filter((tx) => tx.amount <= -LARGE_OUTFLOW_EUR);
  if (!large.length) {
    return { level: 'ok', title: 'Große Abbuchungen', text: `In den nächsten 30 Tagen ist keine Abbuchung ab ${formatEUR(LARGE_OUTFLOW_EUR)} geplant.` };
  }
  const biggest = large.reduce((a, tx) => (tx.amount < a.amount ? tx : a));
  // Coverage follows the day-by-day base forecast through the whole window:
  // a dip below the reserve before the incoming payments arrive counts.
  const end = addDays(f.today, 30);
  const window = f.byId.base.points.filter((p) => p.date <= end);
  const breach = window.find((p) => p.balance < RESERVE_EUR) || null;
  let text = large.length === 1
    ? `1\u00A0größere Abbuchung in den nächsten 30 Tagen: ${biggest.label} am ${formatDate(biggest.date)} (${formatEUR(-biggest.amount)}).`
    : `${large.length}\u00A0größere Abbuchungen in den nächsten 30 Tagen, zusammen ${formatEUR(-sumAmounts(large))}; `
      + `die größte ist ${biggest.label} am ${formatDate(biggest.date)} (${formatEUR(-biggest.amount)}).`;
  if (!breach) {
    text += ` Die Deckung ist gegeben: Im Basis-Szenario bleibt der Kontostand bis ${formatDate(end)} über der Reserve von ${formatEUR(RESERVE_EUR)}.`;
  } else if (breach.date === f.today) {
    text += ` Die Deckung fehlt: Der Kontostand liegt schon heute unter der Reserve von ${formatEUR(RESERVE_EUR)}.`;
  } else {
    text += ` Die Deckung reicht nicht: Im Basis-Szenario fällt der Kontostand am ${formatDate(breach.date)} auf ${formatEUR(breach.balance)} – unter die Reserve von ${formatEUR(RESERVE_EUR)}.`;
  }
  return { level: breach ? 'warning' : 'info', title: 'Große Abbuchungen', text };
}

function taxDeadlines(ds, f) {
  const taxes = f.txs.filter((tx) => tx.status === 'planned' && tx.date > f.today && TAX_CATEGORIES.has(tx.category) && tx.amount < 0);
  if (!taxes.length) {
    return { level: 'info', title: 'Steuertermine', text: 'In der Planung sind keine Steuer- oder SVS-Zahlungen hinterlegt.' };
  }
  const next = taxes[0];
  const days = daysBetween(f.today, next.date);
  let text = `Nächster Steuertermin: ${next.label} am ${formatDate(next.date)} über ${formatEUR(-next.amount)}`;
  text += days <= 7 ? ` – in ${count(days, 'Tag', 'Tagen')}.` : '.';
  // The heaviest single due date within 90 days (e.g. UVA + KöSt + Lohnabgaben on the 15th).
  const end = addDays(f.today, 90);
  const byDate = new Map();
  for (const tx of taxes) {
    if (tx.date > end) continue;
    const entry = byDate.get(tx.date) || { date: tx.date, total: 0, n: 0 };
    entry.total += cents(-tx.amount);
    entry.n += 1;
    byDate.set(tx.date, entry);
  }
  let heaviest = null;
  for (const e of byDate.values()) if (!heaviest || e.total > heaviest.total) heaviest = e;
  if (heaviest && heaviest.n > 1 && heaviest.date !== next.date) {
    text += ` Größter Termin in 90 Tagen: ${formatDate(heaviest.date)} mit ${formatEUR(heaviest.total / 100)} (${count(heaviest.n, 'Zahlung', 'Zahlungen')}).`;
  }
  return { level: days <= 7 ? 'warning' : 'info', title: 'Steuertermine', text };
}

// First forecast day after today on which the balance is back at the reserve,
// and the first day after that on which it drops below again.
function recovery(sc, today) {
  const back = sc.points.find((p) => p.date > today && p.balance >= RESERVE_EUR);
  if (!back) return null;
  const again = sc.points.find((p) => p.date > back.date && p.balance < RESERVE_EUR) || null;
  return { date: back.date, again };
}

function againText(back) {
  return back.again ? `, fällt aber am ${formatDate(back.again.date)} erneut darunter` : '';
}

function scenarioCheck(ds, f) {
  const base = f.byId.base;
  if (base.horizon === f.today) {
    return { level: 'info', title: 'Szenario-Prüfung', text: 'Keine geplanten Buchungen hinterlegt – die Prognose entspricht dem aktuellen Kontostand.' };
  }
  const breaching = f.scenarios.filter((s) => s.breach);
  if (base.breach && base.breach.date === f.today) {
    const back = recovery(base, f.today);
    return {
      level: 'critical',
      title: 'Szenario-Prüfung',
      text: `Szenarien gerechnet: Der Kontostand liegt schon heute unter der Reserve von ${formatEUR(RESERVE_EUR)} (${formatEUR(f.balance)}); `
        + (back
          ? `im Basis-Szenario steigt er erst am ${formatDate(back.date)} wieder darüber${againText(back)}.`
          : `im Basis-Szenario bleibt er bis ${formatDate(base.horizon)} darunter.`),
    };
  }
  if (base.breach) {
    return {
      level: 'critical',
      title: 'Szenario-Prüfung',
      text: `Szenarien gerechnet: Schon im Basis-Szenario fällt der Kontostand am ${formatDate(base.breach.date)} unter die Reserve von ${formatEUR(RESERVE_EUR)} (${formatEUR(base.breach.balance)}).`,
    };
  }
  if (breaching.length) {
    const others = breaching.map((s) => `„${s.label}“ am ${formatDate(s.breach.date)}`).join(', ');
    return {
      level: 'warning',
      title: 'Szenario-Prüfung',
      text: `Szenarien gerechnet: Basis hält die Reserve bis ${formatDate(base.horizon)} (Tiefststand ${formatEUR(base.low.balance)} am ${formatDate(base.low.date)}), unterschritten wird sie im Szenario ${others}.`,
    };
  }
  return {
    level: 'ok',
    title: 'Szenario-Prüfung',
    text: `Szenarien gerechnet: Alle drei Szenarien bleiben bis ${formatDate(base.horizon)} über der Reserve von ${formatEUR(RESERVE_EUR)}; im Basis-Szenario liegt der Tiefststand bei ${formatEUR(base.low.balance)}.`,
  };
}

function categoryTrend(ds, f) {
  const last = shiftMonth(monthKey(f.today), -1);
  const startKey = monthKey(f.start);
  if (last < startKey) {
    return { level: 'info', title: 'Kategorie-Trend', text: `Für einen Monatsvergleich fehlt noch Verlauf: Die Daten beginnen am ${formatDate(f.start)}, der erste volle Monat steht noch aus.` };
  }
  // Comparison months: up to three before the last full month, but only months
  // inside the data – earlier months would count as zero spending.
  const prev = [shiftMonth(last, -3), shiftMonth(last, -2), shiftMonth(last, -1)].filter((ym) => ym >= startKey);
  const rows = CATEGORIES.filter((c) => c.kind === 'expense').map((c) => {
    let cur = 0;
    let before = 0;
    let oneOff = null;
    for (const tx of f.txs) {
      if (tx.status !== 'booked' || tx.category !== c.id || tx.date > f.today || tx.date < f.start) continue;
      const ym = monthKey(tx.date);
      if (ym === last) {
        cur -= cents(tx.amount);
        if (!tx.recurring && tx.amount < 0 && (!oneOff || tx.amount < oneOff.amount)) oneOff = tx;
      } else if (prev.includes(ym)) before -= cents(tx.amount);
    }
    const avg = prev.length ? Math.round(before / prev.length) : 0;
    return { c, cur, avg, diff: cur - avg, oneOff };
  });
  if (!rows.some((r) => r.cur > 0)) {
    return { level: 'info', title: 'Kategorie-Trend', text: `Für ${monthLong(last)} liegen keine gebuchten Ausgaben vor.` };
  }
  const top = rows.filter((r) => r.cur > 0).sort((a, b) => b.cur - a.cur)[0];
  if (!prev.length) {
    return {
      level: 'info',
      title: 'Kategorie-Trend',
      text: `Im ${monthLong(last)} war ${top.c.label} mit ${formatEUR(top.cur / 100)} der größte Posten. Für einen Trend fehlen noch Vormonate – die Daten beginnen am ${formatDate(f.start)}.`,
    };
  }
  // 'dem Oktober' / 'dem Schnitt von Sep–Okt' – always the months actually compared.
  const ref = prev.length === 1 ? `dem ${monthLong(prev[0])}` : `dem Schnitt von ${monthSpan(prev)}`;
  const rising = rows.filter((r) => r.avg > 0 && r.diff > 0).sort((a, b) => b.diff - a.diff);
  if (!rising.length) {
    return {
      level: 'ok',
      title: 'Kategorie-Trend',
      text: `Im ${monthLong(last)} liegt keine Ausgabenkategorie über ${ref}; größter Posten bleibt ${top.c.label} mit ${formatEUR(top.cur / 100)}.`,
    };
  }
  const r = rising[0];
  const pct = (r.diff / r.avg) * 100;
  let text = `${r.c.label} lag im ${monthLong(last)} bei ${formatEUR(r.cur / 100)} – ${percent(pct)} über ${ref} (${formatEUR(r.avg / 100)}).`;
  if (r.oneOff) text += ` Treiber ist die Einmalzahlung ${r.oneOff.label} (${formatEUR(-r.oneOff.amount)}).`;
  return { level: pct >= 50 ? 'warning' : 'info', title: 'Kategorie-Trend', text };
}

function burnCheck(ds, f) {
  const { burn3m, avgNet3m, runwayMonths } = f.k;
  if (!f.kMonths.length) {
    return {
      level: 'info',
      title: 'Burn-Rate & Runway',
      text: `Burn-Rate geprüft: Seit dem Datenbeginn am ${formatDate(f.start)} ist noch kein Monat vollständig – Burn-Rate und Runway folgen nach dem ersten Monatsende.`,
    };
  }
  const span = monthSpan(f.kMonths);
  if (runwayMonths === null) {
    return {
      level: 'ok',
      title: 'Burn-Rate & Runway',
      text: `Burn-Rate geprüft: Ø ${formatEUR(burn3m)} Ausgaben pro Monat (${span}), netto Ø ${signed(avgNet3m)} – die Reserve wird nicht aufgezehrt.`,
    };
  }
  let level = 'info';
  if (runwayMonths < 6) level = 'critical';
  else if (runwayMonths < 12) level = 'warning';
  return {
    level,
    title: 'Burn-Rate & Runway',
    text: `Burn-Rate geprüft: Ø ${formatEUR(burn3m)} Ausgaben pro Monat (${span}), netto Ø ${formatEUR(avgNet3m)} – Runway rund ${decimal1(runwayMonths)} Monate.`,
  };
}

function last30Check(ds, f) {
  const from = addDays(f.today, -29);
  const recent = f.txs.filter((tx) => tx.status === 'booked' && tx.date >= from && tx.date <= f.today);
  const income = sumAmounts(recent.filter((tx) => tx.amount > 0));
  const expense = -sumAmounts(recent.filter((tx) => tx.amount < 0));
  return {
    level: f.k.net30 >= 0 ? 'ok' : 'info',
    title: 'Letzte 30 Tage',
    text: `Letzte 30 Tage ausgewertet: ${formatEUR(income)} Einnahmen und ${formatEUR(expense)} Ausgaben, netto ${signed(f.k.net30)}.`,
  };
}

function reserveCheck(ds, f) {
  const buffer = f.balance - RESERVE_EUR;
  const base = f.byId.base;
  if (buffer < 0) {
    return {
      level: 'critical',
      title: 'Reserve-Prüfung',
      text: `Der Kontostand liegt ${formatEUR(-buffer)} unter der Mindestreserve von ${formatEUR(RESERVE_EUR)}.`,
    };
  }
  let tail;
  if (base.low.balance >= f.balance) tail = 'in der Basis-Planung bleibt er mindestens auf diesem Niveau.';
  else tail = `in der Basis-Planung sinkt er bis ${formatDate(base.low.date)} auf ${formatEUR(base.low.balance - RESERVE_EUR)}.`;
  return {
    level: base.breach ? 'warning' : 'ok',
    title: 'Reserve-Prüfung',
    text: `${formatEUR(buffer)} Puffer über der Mindestreserve von ${formatEUR(RESERVE_EUR)}; ${tail}`,
  };
}

function weekPreview(ds, f) {
  const end = addDays(f.today, 7);
  const week = f.upcoming30.filter((tx) => tx.date <= end);
  if (!week.length) {
    return { level: 'info', title: 'Wochenvorschau', text: `Bis ${formatDate(end)} sind keine Buchungen geplant.` };
  }
  const income = sumAmounts(week.filter((tx) => tx.amount > 0));
  const expense = -sumAmounts(week.filter((tx) => tx.amount < 0));
  return {
    level: 'info',
    title: 'Wochenvorschau',
    text: `Bis ${formatDate(end)} ${week.length === 1 ? 'ist' : 'sind'} ${count(week.length, 'Buchung', 'Buchungen')} geplant: ${formatEUR(income)} Eingänge und ${formatEUR(expense)} Ausgänge (Saldo ${signed(income - expense)}).`,
  };
}

function endOfDay(ds, f) {
  const crit = f.alerts.filter((a) => a.level === 'critical').length;
  const warn = f.alerts.filter((a) => a.level === 'warning').length;
  const parts = [];
  parts.push(crit ? count(crit, 'kritischer Hinweis', 'kritische Hinweise') : 'kein kritischer Hinweis');
  parts.push(warn ? count(warn, 'Warnung', 'Warnungen') : 'keine Warnungen');
  return {
    level: crit ? 'critical' : warn ? 'warning' : 'ok',
    title: 'Tagesabschluss',
    text: `Tagesabschluss erstellt: Kontostand ${formatEUR(f.balance)}, ${parts.join(' und ')} – der Bericht steht bereit.`,
  };
}

const CHECKS_BY_HOUR = {
  8: balanceCheck,
  9: invoiceWatch,
  10: outflowWatch,
  11: taxDeadlines,
  12: scenarioCheck,
  13: categoryTrend,
  14: burnCheck,
  15: last30Check,
  16: reserveCheck,
  17: weekPreview,
  18: endOfDay,
};
const ROTATION = [balanceCheck, invoiceWatch, outflowWatch, taxDeadlines, scenarioCheck, categoryTrend, burnCheck, last30Check, reserveCheck, weekPreview];

// ---------- summary ----------

function buildSummary(ds, f) {
  const base = f.byId.base;
  const cons = f.byId.conservative;
  const buffer = f.balance - RESERVE_EUR;
  const bullets = [];
  bullets.push(buffer >= 0
    ? `Kontostand ${formatEUR(f.balance)} – ${formatEUR(buffer)} über der Mindestreserve.`
    : `Kontostand ${formatEUR(f.balance)} – ${formatEUR(-buffer)} unter der Mindestreserve.`);
  bullets.push(`Nächste 30 Tage: ${formatEUR(f.k.upcomingIn30)} Eingänge und ${formatEUR(f.k.upcomingOut30)} Ausgänge geplant.`);
  const breachToday = Boolean(base.breach && base.breach.date === f.today);
  const back = breachToday ? recovery(base, f.today) : null;
  if (base.horizon === f.today) bullets.push('Keine geplanten Buchungen – die Szenarien entsprechen dem aktuellen Kontostand.');
  else if (breachToday) {
    bullets.push(back
      ? `Im Basis-Szenario steigt der Kontostand erst am ${formatDate(back.date)} wieder über die Reserve${againText(back)}.`
      : `Im Basis-Szenario bleibt der Kontostand bis ${formatDate(base.horizon)} unter der Reserve.`);
  } else if (base.breach) bullets.push(`Schon im Basis-Szenario wird die Reserve am ${formatDate(base.breach.date)} unterschritten.`);
  else if (cons.breach) bullets.push(`Basis hält die Reserve bis ${formatDate(base.horizon)}; im Szenario „${cons.label}“ fällt sie am ${formatDate(cons.breach.date)}.`);
  else bullets.push(`Alle Szenarien halten die Reserve bis ${formatDate(base.horizon)}.`);
  if (!f.kMonths.length) bullets.push('Burn-Rate und Runway folgen nach dem ersten vollen Monat mit Daten.');
  else {
    bullets.push(f.k.runwayMonths === null
      ? `Burn-Rate Ø ${formatEUR(f.k.burn3m)} pro Monat (${monthSpan(f.kMonths)}) ohne negatives Netto – kein Reserveverzehr.`
      : `Burn-Rate Ø ${formatEUR(f.k.burn3m)} pro Monat (${monthSpan(f.kMonths)}), Runway rund ${decimal1(f.k.runwayMonths)} Monate.`);
  }
  const top = categoryBreakdown(ds)[0];
  if (top) bullets.push(`Größter Kostenblock der letzten 90 Tage: ${top.label} mit ${formatEUR(top.total)}.`);

  const nextSteps = [];
  if (breachToday) {
    nextSteps.push('Sofort gegensteuern – der Kontostand liegt schon unter der Reserve: Zahlungseingänge vorziehen oder Ausgaben verschieben.');
  } else if (base.breach) {
    nextSteps.push(`Gegensteuern, bevor am ${formatDate(base.breach.date)} die Reserve fällt: Ausgaben verschieben oder Zahlungseingänge vorziehen.`);
  } else if (cons.breach) {
    nextSteps.push('Puffer für das vorsichtige Szenario aufbauen: offene Rechnungen zeitnah stellen und Zahlungseingänge nachfassen.');
  }
  const large = f.upcoming30.filter((tx) => tx.amount <= -LARGE_OUTFLOW_EUR);
  const biggest = large.length ? large.reduce((a, tx) => (tx.amount < a.amount ? tx : a)) : null;
  if (biggest) {
    nextSteps.push(`Deckung für ${biggest.label} am ${formatDate(biggest.date)} (${formatEUR(-biggest.amount)}) sicherstellen.`);
  }
  // The next tax payment that is not already covered by the step above.
  const tax = f.txs.find((tx) => tx.status === 'planned' && tx.date > f.today && TAX_CATEGORIES.has(tx.category) && tx.amount < 0
    && !(biggest && tx.id === biggest.id));
  if (tax && nextSteps.length < 3) nextSteps.push(`${tax.label} zum ${formatDate(tax.date)} vormerken.`);
  if (!nextSteps.length) nextSteps.push('Keine offenen Punkte – morgen um 08:00 folgt die nächste Kontostand-Prüfung.');

  return {
    title: `Tagesabschluss ${formatDate(f.today)}`,
    balance: f.balance,
    bullets: bullets.slice(0, 5),
    nextSteps: nextSteps.slice(0, 3),
  };
}

// ---------- entry point ----------

export function buildAgentLog(ds, { hours = DEFAULT_HOURS } = {}) {
  const f = collectFacts(ds);
  const list = [...new Set((Array.isArray(hours) ? hours : DEFAULT_HOURS).map((h) => Math.trunc(Number(h))))]
    .filter((h) => Number.isFinite(h) && h >= 0 && h <= 23)
    .sort((a, b) => a - b);
  const entries = list.map((hour) => {
    const check = CHECKS_BY_HOUR[hour] || ROTATION[hour % ROTATION.length];
    const { level, title, text } = check(ds, f);
    return { time: time(hour), level, title, text };
  });
  return { date: f.today, entries, summary: buildSummary(ds, f) };
}

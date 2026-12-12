/**
 * ROI calculator for an offer: the customer's technicians and dispatchers,
 * the plan and the time saved give licence cost, savings, return and payback,
 * with the cumulative net benefit over two years. Prices are the world's
 * plans (Starter, Business).
 */
import type { DemoLocale } from '../../../../store/types';
import { artifactPage, pick } from './page';

export const ROI_DEFAULTS = {
  techs: 40,
  dispatchers: 4,
  minutes: 15,
  hours: 6,
  rate: 58,
  workDays: 220,
  workWeeks: 46,
  business: { key: 'business', price: 79, setup: 14900 },
} as const;

const SCRIPT = String.raw`
var T = DATA.t;
var FIELDS = ['techs', 'dispatchers', 'minutes', 'hours', 'rate'];
function value(id){ return +byId(id).value; }
function plan(){ var p = byId('plan').value; for (var i = 0; i < DATA.plans.length; i++) if (DATA.plans[i].key === p) return DATA.plans[i]; return DATA.plans[0]; }
function render(){
  var techs = value('techs'), disp = value('dispatchers'), minutes = value('minutes'), hours = value('hours'), rate = value('rate');
  byId('techs-out').textContent = num(techs);
  byId('dispatchers-out').textContent = num(disp);
  byId('minutes-out').textContent = num(minutes) + ' min';
  byId('hours-out').textContent = num(hours) + ' h';
  byId('rate-out').textContent = eur(rate);
  var p = plan(), users = techs + disp;
  var licence = users * p.price * 12, setup = p.setup;
  var savedHours = techs * minutes / 60 * DATA.workDays + disp * hours * DATA.workWeeks;
  var savings = savedHours * rate;
  var firstYear = licence + setup;
  var roi = (savings - firstYear) / firstYear;
  var monthlyNet = (savings - licence) / 12;
  byId('r-licence').textContent = eur(licence);
  byId('r-licence-note').textContent = T.users.replace('{n}', num(users)) + ' · ' + eur(p.price) + ' ' + T.perUser + (setup ? ' · ' + T.setup + ' ' + eur(setup) : '');
  byId('r-hours').textContent = num(Math.round(savedHours)) + ' h';
  byId('r-savings').textContent = eur(Math.round(savings));
  byId('r-roi').textContent = pct(roi);
  var cumulative = [], labels = [], total = -setup;
  for (var m = 1; m <= 24; m++) { total += monthlyNet; cumulative.push(Math.round(total)); labels.push(T.monthShort + ' ' + m); }
  var first = -1;
  for (var k = 0; k < cumulative.length; k++) if (cumulative[k] >= 0) { first = k; break; }
  byId('r-payback').textContent = first >= 0 ? num(first + 1) + ' ' + (first === 0 ? T.monthOne : T.months) : T.never;
  columnChart(byId('cumulative'), {
    label: T.cumulative, labels: labels, values: cumulative, fmt: keur,
    color: function(v){ return v < 0 ? 'var(--neg)' : 'var(--pos)'; },
    tip: function(i){ return T.month + ' ' + (i + 1) + '\n' + T.cumulative + ': ' + eur(cumulative[i]); }
  });
}
FIELDS.forEach(function(id){ byId(id).addEventListener('input', render); });
byId('plan').addEventListener('change', render);
render();
onResize(render);
`;

function range(
  id: string,
  label: string,
  min: number,
  max: number,
  step: number,
  value: number
): string {
  return `<div class="control"><label for="${id}"><span>${label}</span><output id="${id}-out"></output></label><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"></div>`;
}

export function roiArtifact(locale: DemoLocale): string {
  const t = (de: string, en: string) => pick(locale, de, en);
  return artifactPage({
    locale,
    title: t('ROI-Rechner Einsatzplanung', 'Field scheduling ROI calculator'),
    kicker: t('Vertrieb · Angebote', 'Sales · Proposals'),
    lede: t(
      'Was Alpenblick Cloud einem Kunden pro Jahr spart, zum Mitrechnen im Termin',
      'What Alpenblick Cloud saves a customer per year, to work through in the meeting'
    ),
    footer: t(
      'Annahmen: 220 Arbeitstage und 46 Arbeitswochen pro Jahr, Preise netto pro Nutzer und Monat bei jährlicher Zahlung. Eine Schätzung, kein Angebot.',
      'Assumptions: 220 working days and 46 working weeks per year, prices net per user and month, billed annually. An estimate, not a quote.'
    ),
    body: `
<section class="card" style="margin-bottom:12px">
  <h2>${t('Eingaben', 'Inputs')}</h2><p class="sub">${t('Werte des Kunden', 'The customer’s figures')}</p>
  <div class="controls">
    ${range('techs', t('Techniker im Außendienst', 'Field technicians'), 5, 300, 5, ROI_DEFAULTS.techs)}
    ${range('dispatchers', t('Disponent:innen', 'Dispatchers'), 1, 30, 1, ROI_DEFAULTS.dispatchers)}
    ${range('minutes', t('Ersparnis je Techniker und Tag', 'Saved per technician per day'), 5, 60, 5, ROI_DEFAULTS.minutes)}
    ${range('hours', t('Ersparnis je Disponent:in und Woche', 'Saved per dispatcher per week'), 0, 20, 1, ROI_DEFAULTS.hours)}
    ${range('rate', t('Interner Stundensatz', 'Internal hourly cost'), 30, 120, 2, ROI_DEFAULTS.rate)}
    <div class="control"><label for="plan"><span>${t('Tarif', 'Plan')}</span></label><select id="plan" style="width:100%;font:inherit;padding:6px 8px;border-radius:8px;border:1px solid var(--line);background:var(--surface);color:var(--ink)"><option value="business" selected>Business</option><option value="starter">Starter</option></select></div>
  </div>
</section>
<section class="tiles">
  <div class="tile"><div class="label">${t('Lizenzkosten pro Jahr', 'Licence cost per year')}</div><div class="value" id="r-licence"></div><div class="note" id="r-licence-note"></div></div>
  <div class="tile"><div class="label">${t('Gesparte Stunden pro Jahr', 'Hours saved per year')}</div><div class="value" id="r-hours"></div></div>
  <div class="tile"><div class="label">${t('Einsparung pro Jahr', 'Savings per year')}</div><div class="value" id="r-savings"></div></div>
  <div class="tile"><div class="label">${t('ROI im ersten Jahr', 'First-year ROI')}</div><div class="value" id="r-roi"></div><div class="note">${t('inkl. Einrichtung', 'incl. setup')}</div></div>
  <div class="tile"><div class="label">${t('Amortisiert nach', 'Pays back after')}</div><div class="value" id="r-payback"></div></div>
</section>
<section class="grid">
  <div class="card wide"><h2>${t('Kumulierter Nutzen', 'Cumulative benefit')}</h2><p class="sub">${t('Einsparung minus Lizenz und Einrichtung, 24 Monate', 'Savings minus licence and setup, 24 months')}</p>
    <div class="legend"><span><span class="sw" style="background:var(--neg)"></span>${t('noch nicht amortisiert', 'not yet paid back')}</span><span><span class="sw" style="background:var(--pos)"></span>${t('Gewinn', 'Gain')}</span></div>
    <div class="chart" id="cumulative"></div></div>
</section>`,
    data: {
      plans: [
        { key: 'starter', price: 29, setup: 4900 },
        ROI_DEFAULTS.business,
      ],
      workDays: ROI_DEFAULTS.workDays,
      workWeeks: ROI_DEFAULTS.workWeeks,
      t: {
        users: t('{n} Nutzer', '{n} users'),
        perUser: t('pro Nutzer/Monat', 'per user/month'),
        setup: t('Einrichtung', 'setup'),
        monthOne: t('Monat', 'month'),
        months: t('Monaten', 'months'),
        never: t('nicht absehbar', 'not in sight'),
        month: t('Monat', 'Month'),
        monthShort: t('M', 'M'),
        cumulative: t('Kumulierter Nutzen', 'Cumulative benefit'),
      },
    },
    script: SCRIPT,
  });
}

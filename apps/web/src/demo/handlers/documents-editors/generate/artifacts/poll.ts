/**
 * Team poll: one question, options as buttons that show their live result as
 * a bar, a percentage and a vote count, a bar chart of the result and a
 * reset. One vote per visit; the vote lives only in the frame (a sandboxed
 * frame has no storage), so reopening the page starts a new visit. The
 * seeded counts are the votes the team has already cast.
 */
import type { DemoLocale } from '../../../../store/types';
import { artifactPage, pick } from './page';

export type PollOption = {
  key: string;
  de: string;
  en: string;
  descriptionDe: string;
  descriptionEn: string;
  short: { de: string; en: string };
  /** Votes already cast by the team. */
  votes: number;
};

/** The team's offices and a remote option; 38 people are asked. */
export const POLL_OPTIONS: readonly PollOption[] = [
  {
    key: 'wien',
    de: 'Wien',
    en: 'Vienna',
    descriptionDe: 'Sprint-Review am Vormittag, danach Heuriger',
    descriptionEn: 'Sprint review in the morning, then a wine tavern',
    short: { de: 'Wien', en: 'Vienna' },
    votes: 9,
  },
  {
    key: 'muenchen',
    de: 'München',
    en: 'Munich',
    descriptionDe: 'Wanderung im Voralpenland mit gemeinsamer Brotzeit',
    descriptionEn: 'Hike in the Alpine foothills with a shared picnic',
    short: { de: 'München', en: 'Munich' },
    votes: 7,
  },
  {
    key: 'berlin',
    de: 'Berlin',
    en: 'Berlin',
    descriptionDe: 'Workshop-Tag und Stadtführung durch die Gründerszene',
    descriptionEn: 'Workshop day and a city tour of the startup scene',
    short: { de: 'Berlin', en: 'Berlin' },
    votes: 6,
  },
  {
    key: 'remote',
    de: 'Online',
    en: 'Online',
    descriptionDe: 'Digitaler Teamtag mit Spieleabend per Videocall',
    descriptionEn: 'Digital team day with a game night over video',
    short: { de: 'Online', en: 'Online' },
    votes: 4,
  },
];

/** People asked: the whole team. */
export const POLL_ELIGIBLE = 38;

const CSS = String.raw`
.poll{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:12px;margin-top:12px}
.card .question{font-size:17px;font-weight:650;margin:0 0 4px}
.opts{display:grid;gap:8px;margin-top:12px}
.opt{position:relative;display:grid;grid-template-columns:1fr auto;align-items:center;gap:2px 12px;width:100%;text-align:left;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:10px;padding:10px 14px;font:inherit;cursor:pointer;overflow:hidden}
.opt .fill{position:absolute;left:0;top:0;bottom:0;background:var(--s1);opacity:.16;pointer-events:none;transition:width .25s}
.opt>span{position:relative}
.opt:hover:not(:disabled){border-color:var(--s1)}
.opt:disabled{cursor:default}
.opt[aria-checked="true"]{border-color:var(--s1);box-shadow:inset 0 0 0 1px var(--s1)}
.opt[aria-checked="true"] .fill{background:var(--s2)}
.opt .name{font-weight:600}
.opt .desc{grid-column:1;color:var(--ink-2);font-size:12px}
.opt .pct{grid-column:2;grid-row:1;text-align:right;font-weight:650;font-variant-numeric:tabular-nums}
.opt .cnt{grid-column:2;grid-row:2;text-align:right;color:var(--ink-2);font-size:12px;font-variant-numeric:tabular-nums}
.mine{color:var(--s2);font-size:12px;font-weight:600;margin-left:8px}
.pollbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;margin-top:12px}
.note{color:var(--ink-2);font-size:12px;margin:0}
.btn{border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:8px;padding:6px 14px;font:inherit;font-size:13px;cursor:pointer}
.btn:hover{background:var(--chip)}
.btn:disabled{opacity:.5;cursor:default}
`;

const SCRIPT = String.raw`
var T = DATA.t, opts = DATA.options, mine = null;
function sum(a){ return a.reduce(function(s, v){ return s + v; }, 0); }
function counts(){ return opts.map(function(o){ return o.votes + (mine === o.key ? 1 : 0); }); }
function leaders(c){ var max = Math.max.apply(null, c); return opts.filter(function(o, i){ return c[i] === max; }); }
function say(text){ byId('status').textContent = text; }
function render(){
  var c = counts(), total = sum(c), lead = leaders(c);
  byId('t-votes').textContent = num(total);
  byId('t-turnout').textContent = pct(total / DATA.eligible);
  byId('t-open').textContent = num(DATA.eligible - total);
  byId('t-leader').textContent = lead.length > 1 ? T.tie : lead[0].name;
  byId('t-leader-note').textContent = lead.length > 1 ? lead.map(function(o){ return o.name; }).join(', ') : pct(Math.max.apply(null, c) / total) + ' ' + T.ofVotes;
  byId('opts').innerHTML = opts.map(function(o, i){
    var share = total ? c[i] / total : 0, isMine = mine === o.key;
    return '<button type="button" class="opt" role="radio" aria-checked="' + isMine + '" data-opt="' + esc(o.key) + '"' + (mine !== null ? ' disabled' : '') + '>' +
      '<span class="fill" style="width:' + (share * 100).toFixed(1) + '%"></span>' +
      '<span class="name">' + esc(o.name) + (isMine ? '<span class="mine">✓ ' + esc(T.yourVote) + '</span>' : '') + '</span>' +
      '<span class="pct">' + pct(share) + '</span>' +
      '<span class="desc">' + esc(o.description) + '</span>' +
      '<span class="cnt">' + num(c[i]) + ' ' + esc(c[i] === 1 ? T.voteOne : T.votes) + '</span></button>';
  }).join('');
  byId('reset').disabled = mine === null;
  columnChart(byId('chart'), {
    label: T.chart, labels: opts.map(function(o){ return o.short; }), values: c, fmt: function(v){ return num(v, v % 1 ? 1 : 0); },
    color: function(v, i){ return opts[i].key === mine ? 'var(--s2)' : 'var(--s1)'; },
    tip: function(i){ return opts[i].name + '\n' + num(c[i]) + ' ' + (c[i] === 1 ? T.voteOne : T.votes) + ' · ' + pct(total ? c[i] / total : 0) + (opts[i].key === mine ? '\n' + T.yourVote : ''); }
  });
  byId('legend-mine').style.display = mine === null ? 'none' : '';
}
byId('opts').addEventListener('click', function(e){
  var b = e.target.closest ? e.target.closest('button[data-opt]') : null;
  if (!b || mine !== null) return;
  mine = b.getAttribute('data-opt');
  render();
  say(T.thanks);
  byId('reset').focus();
});
byId('reset').addEventListener('click', function(){
  if (mine === null) return;
  mine = null;
  render();
  say(T.cleared);
  var first = byId('opts').querySelector('button');
  if (first) first.focus();
});
byId('closes').textContent = T.closes.replace('{date}', dateText(addDays(6), { weekday: 'long', day: 'numeric', month: 'long' }));
say(T.pick);
render();
onResize(render);
`;

export function pollArtifact(locale: DemoLocale): string {
  const t = (de: string, en: string) => pick(locale, de, en);
  return artifactPage({
    locale,
    title: t('Umfrage: Teamtag im Frühjahr', 'Poll: spring team day'),
    kicker: t('People & Culture', 'People & Culture'),
    lede: t(
      'Eine Stimme pro Person, das Ergebnis aktualisiert sich sofort',
      'One vote per person, the result updates right away'
    ),
    footer: t(
      'Anonyme Umfrage unter allen 38 Mitarbeitenden. In dieser Ansicht wird Ihre Stimme nur im geöffneten Fenster gespeichert; „Stimme zurücknehmen“ stellt den Stand der Umfrage wieder her.',
      'Anonymous poll among all 38 employees. In this view your vote is kept only in the open window; “Withdraw vote” restores the poll as it was.'
    ),
    body: `
<section class="tiles">
  <div class="tile"><div class="label">${t('Abgegebene Stimmen', 'Votes cast')}</div><div class="value" id="t-votes"></div></div>
  <div class="tile"><div class="label">${t('Beteiligung', 'Turnout')}</div><div class="value" id="t-turnout"></div><div class="note">${t('von 38 Mitarbeitenden', 'of 38 employees')}</div></div>
  <div class="tile"><div class="label">${t('Noch offen', 'Still open')}</div><div class="value" id="t-open"></div></div>
  <div class="tile"><div class="label">${t('Vorn liegt', 'Leading')}</div><div class="value" id="t-leader"></div><div class="note" id="t-leader-note"></div></div>
</section>
<section class="poll">
  <div class="card">
    <h2 class="question">${t('Wo soll unser Teamtag im Frühjahr stattfinden?', 'Where should our spring team day take place?')}</h2>
    <p class="sub" id="closes"></p>
    <div class="opts" id="opts" role="radiogroup" aria-label="${t('Antwortmöglichkeiten', 'Answers')}"></div>
    <div class="pollbar">
      <p class="note" id="status" role="status" aria-live="polite"></p>
      <button type="button" class="btn" id="reset">${t('Stimme zurücknehmen', 'Withdraw vote')}</button>
    </div>
  </div>
  <div class="card"><h2>${t('Ergebnis', 'Result')}</h2><p class="sub">${t('Stimmen je Antwort', 'Votes per answer')}</p>
    <div class="legend"><span><span class="sw" style="background:var(--s1)"></span>${t('Stimmen', 'Votes')}</span><span id="legend-mine"><span class="sw" style="background:var(--s2)"></span>${t('Ihre Stimme', 'Your vote')}</span></div>
    <div class="chart" id="chart"></div></div>
</section>`,
    data: {
      stampLabel: t('Stand', 'As of'),
      eligible: POLL_ELIGIBLE,
      options: POLL_OPTIONS.map((option) => ({
        key: option.key,
        name: option[locale],
        description: pick(locale, option.descriptionDe, option.descriptionEn),
        short: option.short[locale],
        votes: option.votes,
      })),
      t: {
        tie: t('Gleichstand', 'Tie'),
        ofVotes: t('der Stimmen', 'of votes'),
        votes: t('Stimmen', 'votes'),
        voteOne: t('Stimme', 'vote'),
        yourVote: t('Ihre Stimme', 'Your vote'),
        chart: t('Stimmen je Antwort', 'Votes per answer'),
        pick: t(
          'Bitte wählen Sie eine Antwort aus.',
          'Please choose one answer.'
        ),
        thanks: t(
          'Danke, Ihre Stimme wurde gezählt.',
          'Thank you, your vote has been counted.'
        ),
        cleared: t(
          'Ihre Stimme wurde zurückgenommen. Sie können neu abstimmen.',
          'Your vote has been withdrawn. You can vote again.'
        ),
        closes: t(
          'Abstimmung offen bis {date}',
          'Open for voting until {date}'
        ),
      },
    },
    css: CSS,
    script: SCRIPT,
  });
}

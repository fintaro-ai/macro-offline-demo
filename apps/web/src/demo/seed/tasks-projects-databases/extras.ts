/**
 * Pull requests (Reviews), time entries, forms and polls, and the import
 * ledger, in German and English.
 */
import type { FormRow } from '../../handlers/tasks-projects-databases/forms';
import type {
  ImportEntityRow,
  ImportRunRow,
  SlackJob,
} from '../../handlers/tasks-projects-databases/imports';
import {
  dayAt,
  SYS,
  TPD,
  TPD_KV,
} from '../../handlers/tasks-projects-databases/model';
import {
  assignmentId,
  type PropsRow,
  V,
} from '../../handlers/tasks-projects-databases/properties';
import {
  githubPeople,
  REPOSITORIES,
} from '../../handlers/tasks-projects-databases/reviews-ids';
import type { PullRequestRow } from '../../handlers/tasks-projects-databases/reviews-model';
import type { TaskRow } from '../../handlers/tasks-projects-databases/tasks';
import type { TimeEntryRow } from '../../handlers/tasks-projects-databases/time';
import type { DemoWorld } from '../../store/types';
import type { DemoSeedContext } from '../registry';
import { DEMO_PEOPLE, type DemoText, demoPerson } from '../world';
import { type DbSpec, writeDatabase } from './databases';
import { TASKS } from './work';

const T = (de: string, en: string): DemoText => ({ de, en });

/**
 * One row per person: a pack with fewer people than the seeds' keys maps two
 * keys onto one person, who then answers a sign-up or asks for leave once.
 */
function onePerPerson<Row extends readonly [string, ...unknown[]]>(
  rows: Row[]
): Row[] {
  const seen = new Set<string>();
  return rows.filter(([who]) => {
    const person = demoPerson(who)?.key ?? who;
    if (seen.has(person)) return false;
    seen.add(person);
    return true;
  });
}

function personId(key: string) {
  return demoPerson(key)?.userId ?? DEMO_PEOPLE[0]!.userId;
}

function hash(value: string) {
  let h = 2166136261;
  for (const char of value) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return h >>> 0;
}

// --- pull requests ------------------------------------------------------------------------

type PrSeed = {
  repo: keyof typeof REPOSITORIES;
  number: number;
  title: DemoText;
  author: string;
  status: 'open' | 'closed' | 'merged';
  draft?: boolean;
  reviewers: string[];
  assignees?: string[];
  reviews?: [string, 'approved' | 'changes_requested' | 'commented'][];
  labels: string[];
  checks: 'pass' | 'fail' | 'running';
  age: number;
  updated: number;
  tasks?: string[];
  branch: string;
  body: DemoText;
  files: { path: string; status?: 'added' | 'modified' | 'deleted'; lines: [string, string][] }[];
  comments?: { by: string; body: DemoText; path?: string; line?: number }[];
};

const LABEL_COLORS: Record<string, string> = {
  bug: 'd73a4a',
  feature: 'a2eeef',
  sicherheit: 'b60205',
  security: 'b60205',
  abhaengigkeiten: '0366d6',
  dependencies: '0366d6',
  barrierefreiheit: '7057ff',
  accessibility: '7057ff',
  'release-4.3': '1d76db',
  konflikt: 'fbca04',
  dokumentation: '0075ca',
};

const PRS: PrSeed[] = [
  {
    repo: 'cloud', number: 1842, title: T('SSO: Entra-ID-Anmeldung über OIDC', 'SSO: Entra ID sign-in via OIDC'), author: 'max', status: 'open', reviewers: ['lena', 'david'], assignees: ['max'], reviews: [['david', 'commented']], labels: ['feature', 'release-4.3'], checks: 'pass', age: 6, updated: 0.2, tasks: ['r43-sso'], branch: 'max/alp-110-entra-oidc',
    body: T('## Was\n\nFügt die Anmeldung über **Microsoft Entra ID** per OpenID Connect hinzu.\n\n- Discovery über die Mandanten-URL\n- Just-in-time-Provisionierung\n- Zuordnung Gruppen → Rollen\n\n## Testen\n\n1. Testmandant in den Einstellungen hinterlegen\n2. Mit `test@hofmann-maschinenbau.example` anmelden\n\nCloses ALP-110', '## What\n\nAdds sign-in through **Microsoft Entra ID** with OpenID Connect.\n\n- Discovery from the tenant URL\n- Just-in-time provisioning\n- Groups → roles mapping\n\n## Testing\n\n1. Add the test tenant in settings\n2. Sign in as `test@hofmann-maschinenbau.example`\n\nCloses ALP-110'),
    files: [
      { path: 'crates/auth/src/oidc/entra.rs', status: 'added', lines: [['+', 'pub struct EntraTenant {'], ['+', '    pub tenant_id: String,'], ['+', '    pub client_id: String,'], ['+', '}'], ['+', ''], ['+', 'impl EntraTenant {'], ['+', '    pub fn discovery_url(&self) -> String {'], ['+', '        format!("https://login.example/{}/v2.0/.well-known/openid-configuration", self.tenant_id)'], ['+', '    }'], ['+', '}']] },
      { path: 'crates/auth/src/roles.rs', lines: [[' ', 'pub fn role_for_groups(groups: &[String]) -> Role {'], ['-', '    Role::Member'], ['+', '    if groups.iter().any(|g| g == "alpenblick-admins") {'], ['+', '        return Role::Admin;'], ['+', '    }'], ['+', '    Role::Member'], [' ', '}']] },
    ],
    comments: [
      { by: 'reviewbot', body: T('**Zusammenfassung:** Neue OIDC-Anbindung für Entra ID. Bitte prüfen Sie das Ablaufen der Refresh-Tokens (Zeile 42).', '**Summary:** New OIDC connection for Entra ID. Please check refresh token expiry (line 42).') },
      { by: 'david', body: T('Sollten wir die Gruppen-ID statt des Namens verwenden? Namen können sich ändern.', 'Should we use the group id instead of the name? Names can change.'), path: 'crates/auth/src/roles.rs', line: 3 },
    ],
  },
  {
    repo: 'techniker-app', number: 412, title: T('Offline-Sync: Konfliktauflösung per Feld', 'Offline sync: per-field conflict resolution'), author: 'david', status: 'open', reviewers: ['max', 'lena'], assignees: ['david'], reviews: [['max', 'changes_requested']], labels: ['feature', 'release-4.3'], checks: 'fail', age: 4, updated: 0.1, tasks: ['r43-sync', 'r43-offline'], branch: 'david/alp-102-feldkonflikte',
    body: T('Löst Konflikte pro Feld statt pro Datensatz. Gewinnt immer die jüngste Änderung je Feld; Fotos werden zusammengeführt.\n\n- [x] Unit-Tests\n- [ ] Lasttest mit 500 Geräten', 'Resolves conflicts per field instead of per record. The latest change per field wins; photos are merged.\n\n- [x] Unit tests\n- [ ] Load test with 500 devices'),
    files: [
      { path: 'app/src/sync/merge.ts', lines: [[' ', 'export function merge(local: Job, remote: Job): Job {'], ['-', '  return local.updatedAt > remote.updatedAt ? local : remote;'], ['+', '  const result = { ...remote };'], ['+', '  for (const field of FIELDS) {'], ['+', '    if (local.changedAt[field] > remote.changedAt[field]) result[field] = local[field];'], ['+', '  }'], ['+', '  result.photos = unionBy(local.photos, remote.photos, (p) => p.id);'], ['+', '  return result;'], [' ', '}']] },
      { path: 'app/src/sync/merge.test.ts', status: 'added', lines: [['+', "it('keeps the newer value per field', () => {"], ['+', '  expect(merge(a, b).status).toBe(\'erledigt\');'], ['+', '});']] },
    ],
    comments: [
      { by: 'max', body: T('Bitte noch den Fall abdecken, dass ein Einsatz auf beiden Seiten gelöscht wurde.', 'Please also cover a job deleted on both sides.') },
      { by: 'ci', body: T('❌ `e2e-android` fehlgeschlagen: Zeitüberschreitung beim Sync-Test (120 s).', '❌ `e2e-android` failed: sync test timed out (120 s).') },
    ],
  },
  {
    repo: 'cloud', number: 1851, title: T('Fix: Login-Schleife nach Passwort-Reset (Safari)', 'Fix: login loop after password reset (Safari)'), author: 'david', status: 'open', reviewers: ['lena'], assignees: ['david'], labels: ['bug'], checks: 'pass', age: 1, updated: 0.05, tasks: ['r43-bug-login'], branch: 'david/alp-109-safari-reset',
    body: T('Safari verwirft das Session-Cookie nach dem Redirect. Wir setzen `SameSite=Lax` und leiten erst nach dem Speichern weiter.', 'Safari drops the session cookie after the redirect. We set `SameSite=Lax` and redirect only after saving.'),
    files: [{ path: 'web/src/auth/reset.ts', lines: [[' ', 'await savePassword(token, password);'], ['-', "location.href = '/login';"], ['+', "await refreshSession({ sameSite: 'lax' });"], ['+', "router.navigate('/home');"]] }],
  },
  {
    repo: 'cloud', number: 1838, title: T('Audit-Log-Export als CSV und Syslog', 'Audit log export as CSV and syslog'), author: 'felix', status: 'open', reviewers: ['max'], assignees: ['felix', 'david'], reviews: [['max', 'approved']], labels: ['feature', 'sicherheit'], checks: 'pass', age: 9, updated: 1, tasks: ['r43-audit'], branch: 'felix/alp-108-audit-export',
    body: T('Exportiert Audit-Ereignisse als CSV oder per Syslog (RFC 5424) an ein SIEM.', 'Exports audit events as CSV or via syslog (RFC 5424) to a SIEM.'),
    files: [{ path: 'crates/audit/src/export.rs', status: 'added', lines: [['+', 'pub fn to_csv(events: &[AuditEvent]) -> String {'], ['+', '    events.iter().map(AuditEvent::csv_line).collect::<Vec<_>>().join("\\n")'], ['+', '}']] }],
  },
  {
    repo: 'kundenportal', number: 88, title: T('Barrierefreiheit: Fokusreihenfolge und Kontraste', 'Accessibility: focus order and contrast'), author: 'elif', status: 'open', draft: true, reviewers: ['lukas'], labels: ['barrierefreiheit'], checks: 'running', age: 2, updated: 0.3, tasks: ['portal-kontrast', 'portal-bfsg'], branch: 'elif/portal-a11y',
    body: T('Entwurf: Kontraste auf 4,5:1 angehoben, Fokusrahmen sichtbar gemacht.', 'Draft: contrast raised to 4.5:1, focus rings made visible.'),
    files: [{ path: 'src/styles/tokens.css', lines: [['-', '--ink-muted: #8a8f98;'], ['+', '--ink-muted: #5f6670;'], ['+', '--focus-ring: 2px solid #1d4ed8;']] }],
  },
  {
    repo: 'kundenportal', number: 86, title: T('Rechnungsdownload über neue API', 'Invoice download through the new API'), author: 'david', status: 'open', reviewers: ['lukas', 'lena'], assignees: ['david'], labels: ['feature'], checks: 'pass', age: 5, updated: 2, tasks: ['portal-api'], branch: 'david/portal-rechnungen',
    body: T('Neue Route `GET /invoices/{id}/pdf` mit Zugriffsprüfung je Kundenkonto.', 'New route `GET /invoices/{id}/pdf` with access checks per customer account.'),
    files: [{ path: 'api/src/routes/invoices.ts', status: 'added', lines: [['+', "router.get('/invoices/:id/pdf', requireCustomer, async (ctx) => {"], ['+', '  ctx.body = await renderInvoicePdf(ctx.params.id);'], ['+', '});']] }],
  },
  {
    repo: 'infra', number: 231, title: T('Backup: tägliche Wiederherstellungsprobe', 'Backups: daily restore check'), author: 'tobias', status: 'open', reviewers: ['max', 'felix'], labels: ['sicherheit'], checks: 'pass', age: 3, updated: 0.8, tasks: ['iso-backup'], branch: 'tobias/restore-check',
    body: T('Spielt jede Nacht das letzte Backup in eine Wegwerf-Datenbank ein und meldet das Ergebnis an das Monitoring.', 'Restores the latest backup into a throwaway database every night and reports the result to monitoring.'),
    files: [{ path: 'jobs/restore-check.yaml', status: 'added', lines: [['+', 'schedule: "0 3 * * *"'], ['+', 'steps:'], ['+', '  - restore: latest'], ['+', '  - verify: row-counts']] }],
  },
  {
    repo: 'cloud', number: 1847, title: T('Abhängigkeiten aktualisieren (Woche 48)', 'Update dependencies (week 48)'), author: 'deps', status: 'open', reviewers: ['david'], labels: ['abhaengigkeiten'], checks: 'pass', age: 2, updated: 1.5, branch: 'paketwart/woche-48',
    body: T('Aktualisiert 7 Pakete, darunter einen Sicherheitsfix im XML-Parser.', 'Updates 7 packages, including a security fix in the XML parser.'),
    files: [{ path: 'Cargo.lock', lines: [['-', 'version = "0.31.2"'], ['+', 'version = "0.31.4"']] }],
  },
  {
    repo: 'techniker-app', number: 409, title: T('Sync-Status-Leiste in der App', 'Sync status bar in the app'), author: 'elif', status: 'open', reviewers: ['david'], reviews: [['david', 'approved']], labels: ['feature', 'release-4.3'], checks: 'pass', age: 7, updated: 1.2, tasks: ['r43-offline-ui'], branch: 'elif/sync-leiste',
    body: T('Zeigt „Offline – 3 Änderungen ausstehend“ und den Zeitpunkt der letzten Synchronisierung.', 'Shows “Offline – 3 changes pending” and the time of the last sync.'),
    files: [{ path: 'app/src/ui/SyncBar.tsx', status: 'added', lines: [['+', 'export function SyncBar(props: { pending: number }) {'], ['+', '  return <div role="status">{t(\'sync.pending\', { count: props.pending })}</div>;'], ['+', '}']] }],
  },
  {
    repo: 'cloud', number: 1830, title: T('Zeitzonen bei Einsätzen über Mitternacht', 'Time zones for jobs past midnight'), author: 'david', status: 'merged', reviewers: ['max'], reviews: [['max', 'approved']], labels: ['bug'], checks: 'pass', age: 10, updated: 1.1, tasks: ['r43-bug-tz'], branch: 'david/alp-111-mitternacht',
    body: T('Speichert Einsätze in UTC und rechnet erst in der Anzeige in die Zeitzone des Standorts um.', 'Stores jobs in UTC and converts to the site’s time zone only for display.'),
    files: [{ path: 'crates/schedule/src/time.rs', lines: [['-', 'let end = start + duration;'], ['+', 'let end = start.checked_add(duration).ok_or(TimeError::Overflow)?;']] }],
  },
  {
    repo: 'cloud', number: 1826, title: T('Performance: Einsatzplan-Abfrage mit Index', 'Performance: index for the schedule query'), author: 'felix', status: 'merged', reviewers: ['david'], reviews: [['david', 'approved']], labels: ['feature'], checks: 'pass', age: 14, updated: 6, tasks: ['r43-perf'], branch: 'felix/plan-index',
    body: T('Neuer Index auf `(team_id, starts_at)`: Ladezeit von 2,4 s auf 0,6 s.', 'New index on `(team_id, starts_at)`: load time from 2.4 s to 0.6 s.'),
    files: [{ path: 'migrations/20261116_schedule_index.sql', status: 'added', lines: [['+', 'CREATE INDEX CONCURRENTLY schedule_team_start ON schedule (team_id, starts_at);']] }],
  },
  {
    repo: 'infra', number: 227, title: T('Rechenzentrum Süd: zweite Availability Zone', 'Rechenzentrum Süd: second availability zone'), author: 'max', status: 'merged', reviewers: ['tobias'], reviews: [['tobias', 'approved']], labels: ['sicherheit'], checks: 'pass', age: 20, updated: 12, branch: 'max/az2',
    body: T('Verteilt die Datenbank-Replikate auf zwei Brandabschnitte in Nürnberg.', 'Spreads database replicas across two fire zones in Nuremberg.'),
    files: [{ path: 'terraform/db.tf', lines: [['-', 'zones = ["nbg-1"]'], ['+', 'zones = ["nbg-1", "nbg-2"]']] }],
  },
  {
    repo: 'kundenportal', number: 84, title: T('Prototyp: neue Startseite', 'Prototype: new home page'), author: 'elif', status: 'merged', reviewers: ['lukas'], reviews: [['lukas', 'approved']], labels: ['feature'], checks: 'pass', age: 16, updated: 9, tasks: ['portal-proto'], branch: 'elif/startseite',
    body: T('Startseite mit offenen Rechnungen, letzten Tickets und Wartungsterminen.', 'Home page with open invoices, latest tickets and maintenance dates.'),
    files: [{ path: 'src/pages/Home.tsx', lines: [['+', '<OpenInvoices />'], ['+', '<RecentTickets />']] }],
  },
  {
    repo: 'cloud', number: 1812, title: T('Faxversand für Einsatzberichte', 'Fax delivery for job reports'), author: 'tobias', status: 'closed', reviewers: ['max'], labels: ['feature'], checks: 'fail', age: 30, updated: 9, tasks: ['canceled-fax'], branch: 'tobias/fax',
    body: T('Verworfen: Kein Kunde nutzt Fax mehr.', 'Dropped: no customer uses fax anymore.'),
    files: [{ path: 'crates/reports/src/fax.rs', status: 'added', lines: [['+', '// TODO']] }],
  },
  {
    repo: 'infra', number: 233, title: T('Monitoring: Alarm bei Sync-Fehlerrate > 2 %', 'Monitoring: alert when sync error rate > 2%'), author: 'felix', status: 'open', reviewers: ['tobias', 'lena'], labels: ['release-4.3'], checks: 'pass', age: 1, updated: 0.4, branch: 'felix/sync-alarm',
    body: T('Neue Alarmregel für die Sync-Fehlerrate mit Eskalation an die Rufbereitschaft.', 'New alert rule for the sync error rate with escalation to on-call.'),
    files: [{ path: 'monitoring/alerts/sync.yaml', status: 'added', lines: [['+', 'alert: SyncErrorRateHigh'], ['+', 'expr: rate(sync_errors[5m]) / rate(sync_total[5m]) > 0.02']] }],
  },
  {
    repo: 'cloud', number: 1849, title: T('Doku: Release Notes 4.3 (Entwurf)', 'Docs: release notes 4.3 (draft)'), author: 'lukas', status: 'open', draft: true, reviewers: ['max'], labels: ['dokumentation', 'release-4.3'], checks: 'pass', age: 2, updated: 0.9, tasks: ['r43-notes'], branch: 'lukas/release-notes-43',
    body: T('Erster Entwurf der Release Notes auf Deutsch und Englisch.', 'First draft of the release notes in German and English.'),
    files: [{ path: 'docs/release-notes/4.3.md', status: 'added', lines: [['+', '# Release 4.3 „Gletscher“'], ['+', ''], ['+', '- Offline-Modus für die Techniker-App']] }],
  },
  {
    repo: 'kundenportal', number: 89, title: T('Ticketübersicht: Filter nach Status', 'Ticket overview: filter by status'), author: 'felix', status: 'open', reviewers: ['elif'], labels: ['feature', 'konflikt'], checks: 'pass', age: 1, updated: 0.6, tasks: ['portal-tickets'], branch: 'felix/ticket-filter',
    body: T('Filter „Offen / In Bearbeitung / Erledigt“ in der Ticketübersicht. Hat einen Konflikt mit `main`.', '“Open / In progress / Done” filter in the ticket overview. Conflicts with `main`.'),
    files: [{ path: 'src/pages/Tickets.tsx', lines: [['+', '<StatusFilter value={status} onChange={setStatus} />']] }],
  },
];

function patchOf(lines: [string, string][]) {
  const removed = lines.filter(([mark]) => mark !== '+').length;
  const added = lines.filter(([mark]) => mark !== '-').length;
  return `@@ -1,${removed} +1,${added} @@\n${lines.map(([mark, line]) => `${mark}${line}`).join('\n')}\n`;
}

export function seedPullRequests(world: DemoWorld, ctx: DemoSeedContext) {
  const prs: Record<string, PullRequestRow> = {};
  PRS.forEach((seed, index) => {
    const id = ctx.ids.uuid(`tpd:pr:${seed.repo}:${seed.number}`);
    const created = ctx.at({ days: -seed.age, hours: -(index % 6) });
    const updated = ctx.at({ hours: -Math.round(seed.updated * 24) - 1 });
    const files = seed.files.map((file) => ({
      path: file.path,
      status: file.status ?? 'modified',
      additions: file.lines.filter(([mark]) => mark === '+').length,
      deletions: file.lines.filter(([mark]) => mark === '-').length,
      patch: patchOf(file.lines),
    }));
    const checks =
      seed.checks === 'running'
        ? [{ name: 'build', status: 'completed', conclusion: 'success' }, { name: 'tests', status: 'in_progress', conclusion: null }]
        : [
            { name: 'build', status: 'completed', conclusion: 'success' },
            { name: 'tests', status: 'completed', conclusion: 'success' },
            { name: seed.repo === 'techniker-app' ? 'e2e-android' : 'lint', status: 'completed', conclusion: seed.checks === 'fail' ? 'failure' : 'success' },
          ];
    const labels = seed.labels.map((key) => {
      const english: Record<string, string> = { sicherheit: 'security', abhaengigkeiten: 'dependencies', barrierefreiheit: 'accessibility', konflikt: 'conflict', dokumentation: 'documentation' };
      const name = ctx.locale === 'en' ? english[key] ?? key : key;
      return { name, color: LABEL_COLORS[key] ?? 'cccccc' };
    });
    prs[id] = {
      id,
      githubKey: `alpenblick/${seed.repo}/pull/${seed.number}`,
      owner: 'alpenblick',
      repo: seed.repo,
      repositoryId: REPOSITORIES[seed.repo]!,
      number: seed.number,
      title: ctx.text(seed.title),
      description: ctx.text(seed.body),
      status: seed.status,
      draft: Boolean(seed.draft),
      authorKey: seed.author,
      assigneeKeys: seed.assignees ?? [],
      reviewerKeys: seed.reviewers,
      reviews: (seed.reviews ?? []).map(([key, state], reviewIndex) => ({ key, state, submittedAt: ctx.at({ days: -Math.max(0, seed.age - 1 - reviewIndex), hours: -2 }) })),
      labels,
      checks,
      comments: (seed.comments ?? []).map((comment, commentIndex) => ({
        id: 900_000 + index * 10 + commentIndex,
        authorKey: comment.by,
        body: ctx.text(comment.body),
        createdAt: ctx.at({ days: -Math.max(0, seed.age - 1), hours: commentIndex * 3 }),
        path: comment.path,
        line: comment.line,
        bot: comment.by === 'ci' || comment.by === 'reviewbot' || comment.by === 'deps',
      })),
      additions: files.reduce((sum, file) => sum + file.additions, 0) * 9 + (seed.number % 40),
      deletions: files.reduce((sum, file) => sum + file.deletions, 0) * 4 + (seed.number % 13),
      headBranch: seed.branch,
      baseBranch: 'main',
      files,
      createdAt: created,
      updatedAt: updated,
      mergedAt: seed.status === 'merged' ? updated : null,
      closedAt: seed.status === 'open' ? null : updated,
      mergedByKey: seed.status === 'merged' ? seed.reviewers[0] ?? 'max' : null,
      taskIds: (seed.tasks ?? []).map((key) => ctx.ids.uuid(`tpd:task:${key}`)),
    };
  });
  world.tables[TPD.prs] = prs;
  // Lena's linked GitHub identity, so the Reviews "me" scopes work.
  world.kv['auth:github-link'] = {
    github_user_id: '81200101',
    github_username: githubPeople().lena!.login,
    reauthentication_required: false,
  };
}

// --- time entries -----------------------------------------------------------------------

const NOTES: DemoText[] = [
  T('Abstimmung mit dem Team', 'Sync with the team'),
  T('Umsetzung', 'Implementation'),
  T('Review und Korrekturen', 'Review and fixes'),
  T('Kundentermin', 'Customer meeting'),
  T('Recherche', 'Research'),
  T('Dokumentation', 'Documentation'),
];

function seedTime(world: DemoWorld, ctx: DemoSeedContext) {
  const entries: Record<string, TimeEntryRow> = {};
  const props = world.tables[TPD.props] as Record<string, PropsRow>;
  const tasks = world.tables[TPD.tasks] as Record<string, TaskRow>;
  for (const task of TASKS) {
    if (task.s === 'b' || task.s === 'x') continue;
    const taskId = ctx.ids.uuid(`tpd:task:${task.key}`);
    if (!tasks[taskId]) continue;
    const count = 2 + (hash(task.key) % 5);
    let total = 0;
    for (let index = 0; index < count; index += 1) {
      const who = task.a[index % task.a.length] ?? 'lena';
      const daysAgo = (hash(`${task.key}:${index}`) % 18) + (task.s === 'd' ? Math.max(0, -(task.due ?? 0)) : 0);
      const weekday = new Date(ctx.now.getTime() - daysAgo * 86_400_000).getDay();
      const day = weekday === 0 ? daysAgo + 2 : weekday === 6 ? daysAgo + 1 : daysAgo;
      const minutes = [30, 45, 60, 90, 120, 150, 180, 240][hash(`${task.key}:m:${index}`) % 8]!;
      const id = ctx.ids.uuid(`tpd:time:${task.key}:${index}`);
      const start = ctx.at({ days: -day, hours: -((hash(id) % 6) + 1) });
      entries[id] = {
        id,
        taskId,
        userId: personId(who),
        date: localDate(ctx.now, -day),
        minutes,
        note: ctx.text(NOTES[hash(`${task.key}:n:${index}`) % NOTES.length]!),
        startedAt: null,
        endedAt: null,
        source: index % 3 === 0 ? 'TIMER' : 'MANUAL',
        createdAt: start,
        updatedAt: start,
      };
      total += minutes;
    }
    const row = (props[taskId] ??= { id: taskId, entityType: 'DOCUMENT', values: {} });
    row.values[SYS.TIME_LOGGED] = { aid: assignmentId(taskId, SYS.TIME_LOGGED), value: V.number(total) };
  }
  world.tables[TPD.timeEntries] = entries;
}

function localDate(now: Date, days: number) {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// --- forms and polls ------------------------------------------------------------------------

const SATISFACTION = [
  { key: '5', label: T('Sehr zufrieden', 'Very satisfied'), color: 'green' },
  { key: '4', label: T('Zufrieden', 'Satisfied'), color: 'teal' },
  { key: '3', label: T('Neutral', 'Neutral'), color: 'gray' },
  { key: '2', label: T('Unzufrieden', 'Dissatisfied'), color: 'orange' },
  { key: '1', label: T('Sehr unzufrieden', 'Very dissatisfied'), color: 'red' },
];
const MODULES = [
  { key: 'plan', label: T('Einsatzplanung', 'Scheduling'), color: 'blue' },
  { key: 'wartung', label: T('Wartung', 'Maintenance'), color: 'purple' },
  { key: 'portal', label: T('Kundenportal', 'Customer portal'), color: 'teal' },
  { key: 'app', label: T('Techniker-App', 'Technician app'), color: 'orange' },
  { key: 'berichte', label: T('Berichte', 'Reports'), color: 'gray' },
];
const RECOMMEND = [
  { key: 'ja', label: T('Ja, sicher', 'Yes, definitely'), color: 'green' },
  { key: 'eherja', label: T('Eher ja', 'Probably'), color: 'teal' },
  { key: 'ehernein', label: T('Eher nein', 'Probably not'), color: 'orange' },
  { key: 'nein', label: T('Nein', 'No'), color: 'red' },
];

const SURVEY_ROWS: [string, string, string[], string, DemoText, boolean][] = [
  ['Brauerei Kaltenbach KG', '5', ['plan', 'app'], 'ja', T('Die App spart unseren Fahrern täglich Zeit.', 'The app saves our drivers time every day.'), true],
  ['Bäckerei Steinbauer GmbH', '4', ['plan'], 'eherja', T('Filialplanung für Feiertage wäre hilfreich.', 'Branch planning for public holidays would help.'), true],
  ['Stadtwerke Feldkirch', '4', ['wartung', 'app', 'berichte'], 'ja', T('Offline-Modus ist für uns entscheidend.', 'Offline mode is essential for us.'), true],
  ['Bergwerk Outdoor GmbH', '3', ['portal'], 'eherja', T('Export nach Excel verbessern.', 'Improve the Excel export.'), false],
  ['Hofmann Maschinenbau GmbH', '4', ['wartung', 'portal'], 'ja', T('SSO mit Entra ID bitte bald.', 'SSO with Entra ID soon, please.'), true],
  ['Praxisgemeinschaft Dr. Weber', '3', ['plan'], 'eherja', T('Mehr Infos zum Datenschutz.', 'More information on data protection.'), true],
  ['Donautal Logistik AG', '4', ['plan', 'berichte'], 'eherja', T('Telematik-Schnittstelle wäre ideal.', 'A telematics interface would be ideal.'), true],
  ['Gasthof Seewirt', '5', ['plan'], 'ja', T('Schichtplanung endlich ohne Excel.', 'Shift planning without spreadsheets at last.'), false],
  ['Elektro Huber OG', '4', ['app', 'wartung'], 'ja', T('Fotos direkt am Einsatz anhängen ist super.', 'Attaching photos right at the job is great.'), true],
  ['Kältetechnik Pölzl GmbH', '2', ['wartung'], 'ehernein', T('Wartungsintervalle sind zu starr.', 'Maintenance intervals are too rigid.'), true],
  ['Hausverwaltung Gruber & Söhne', '4', ['portal'], 'eherja', T('Mieterportal wäre ein Wunsch.', 'A tenant portal would be nice.'), false],
  ['Installateur Wallner', '5', ['plan', 'app'], 'ja', T('Läuft stabil, guter Support.', 'Runs reliably, good support.'), false],
  ['Gemeindewerke Hall', '3', ['wartung', 'berichte'], 'eherja', T('Berichte für den Gemeinderat vereinfachen.', 'Simplify reports for the municipal council.'), true],
  ['Spedition Lindner', '4', ['plan'], 'ja', T('Tourenplanung integriert – danke!', 'Route planning built in – thanks!'), true],
  ['Holzbau Kogler', '3', ['plan', 'app'], 'eherja', T('App auf älteren Tablets langsam.', 'App is slow on older tablets.'), false],
  ['Wasserverband Ennstal', '4', ['wartung', 'portal'], 'ja', T('Störungsmeldungen im Portal sind top.', 'Fault reports in the portal are great.'), true],
  ['Bäckerei Mühlviertel', '5', ['plan'], 'ja', T('Einfach zu bedienen.', 'Easy to use.'), false],
  ['Aufzugsdienst Steiner', '4', ['wartung', 'app'], 'eherja', T('Checklisten pro Anlage ergänzen.', 'Add checklists per installation.'), true],
  ['Facility Partner Graz', '2', ['portal', 'berichte'], 'ehernein', T('Ladezeiten im Portal zu lang.', 'Portal loading times too long.'), true],
  ['Kanalservice Brunner', '4', ['app'], 'ja', T('Offline-Funktion dringend gebraucht.', 'Offline function urgently needed.'), true],
  ['Gärtnerei Lindenhof', '5', ['plan'], 'ja', T('Saisonplanung klappt hervorragend.', 'Seasonal planning works brilliantly.'), false],
  ['Heizungsbau Reiter', '3', ['wartung'], 'eherja', T('Ersatzteilbestellung direkt aus dem Auftrag.', 'Order spare parts right from the job.'), true],
  ['Stadtwerke Gmunden', '4', ['wartung', 'app', 'portal'], 'ja', T('Gute Erfahrungen mit dem Rollout.', 'Good experience with the roll-out.'), true],
  ['Malerei Fasching', '4', ['plan'], 'eherja', T('Kalender-Sync mit Outlook gewünscht.', 'Would like calendar sync with Outlook.'), false],
  ['Reinigung Sauber & Co', '3', ['plan', 'berichte'], 'eherja', T('Mehr Vorlagen für Berichte.', 'More report templates.'), false],
  ['Solartechnik Ennsboden', '5', ['app', 'wartung'], 'ja', T('Wartungsprotokolle per App – perfekt.', 'Maintenance logs in the app – perfect.'), true],
];

function writeForm(world: DemoWorld, ctx: DemoSeedContext, form: Omit<FormRow, 'createdAt' | 'updatedAt' | 'trashedAt'> & { created: number }) {
  const forms = (world.tables[TPD.forms] ??= {}) as Record<string, FormRow>;
  const { created, ...rest } = form;
  forms[form.id] = { ...rest, createdAt: ctx.at({ days: created }), updatedAt: ctx.at({ hours: -5 }), trashedAt: null };
}

export function seedForms(world: DemoWorld, ctx: DemoSeedContext) {
  // Survey: Kundenzufriedenheit Q4 2026.
  const surveySpec: DbSpec = {
    key: 'umfrage-q4',
    name: T('Kundenzufriedenheit Q4 2026', 'Customer satisfaction Q4 2026'),
    owner: 'katharina',
    created: -21,
    tables: [
      {
        key: 'antworten',
        name: T('Antworten', 'Responses'),
        columns: [
          { key: 'firma', name: T('Firma', 'Company'), type: 'text' },
          { key: 'zufriedenheit', name: T('Wie zufrieden sind Sie insgesamt mit Alpenblick Cloud?', 'How satisfied are you with Alpenblick Cloud overall?'), type: 'select', options: SATISFACTION },
          { key: 'module', name: T('Welche Module nutzen Sie?', 'Which modules do you use?'), type: 'multi_select', options: MODULES },
          { key: 'empfehlung', name: T('Würden Sie uns weiterempfehlen?', 'Would you recommend us?'), type: 'select', options: RECOMMEND },
          { key: 'vorschlag', name: T('Was sollen wir verbessern?', 'What should we improve?'), type: 'text' },
          { key: 'kontakt', name: T('Dürfen wir Sie für ein Gespräch kontaktieren?', 'May we contact you for a follow-up call?'), type: 'boolean' },
          { key: 'eingereicht', name: T('Eingereicht', 'Submitted'), type: 'date' },
        ],
        rows: SURVEY_ROWS.map(([firma, zufriedenheit, module, empfehlung, vorschlag, kontakt], index) => ({
          firma,
          zufriedenheit: { opt: zufriedenheit },
          module: { opt: module },
          empfehlung: { opt: empfehlung },
          vorschlag,
          kontakt,
          eingereicht: { date: -Math.max(0, 20 - index) },
        })),
        views: [
          { key: 'alle', name: T('Alle Antworten', 'All responses'), kind: 'table' },
          { key: 'board', name: T('Nach Zufriedenheit', 'By satisfaction'), kind: 'board', groupBy: 'zufriedenheit', cardFields: ['empfehlung', 'module'] },
        ],
      },
    ],
  };
  const survey = writeDatabase(world, ctx, surveySpec);
  const q = (table: string, key: string, required: boolean, widget: string | null, help: DemoText = T('', '')) => ({
    id: ctx.ids.uuid(`tpd:form-question:${table}:${key}`),
    column: survey.column('antworten', key),
    helpText: ctx.text(help),
    required,
    widget,
  });
  writeForm(world, ctx, {
    id: ctx.ids.uuid('tpd:form:umfrage-q4'),
    databaseId: survey.db,
    tableId: survey.table('antworten'),
    name: ctx.text(surveySpec.name),
    description: ctx.text(T('Ihre Meinung hilft uns, Alpenblick Cloud besser zu machen. Die Umfrage dauert etwa 2 Minuten.', 'Your feedback helps us improve Alpenblick Cloud. The survey takes about 2 minutes.')),
    ownerId: personId('katharina'),
    anonymous: false,
    audience: 'public',
    closesAt: dayAt(ctx.now, 12),
    confirmationMessage: ctx.text(T('Vielen Dank für Ihr Feedback! Das Team der Alpenblick Software GmbH', 'Thank you for your feedback! The Alpenblick Software GmbH team')),
    status: 'open',
    responsesVisible: true,
    tallyVisible: true,
    accentColor: '#1d6fb8',
    isHiddenInDrive: false,
    respondentColumnId: null,
    submittedColumnId: survey.column('antworten', 'eingereicht'),
    sections: [
      {
        id: ctx.ids.uuid('tpd:form-section:umfrage:1'),
        kind: 'questions',
        title: ctx.text(T('Ihre Erfahrung', 'Your experience')),
        description: '',
        questions: [
          q('umfrage', 'firma', true, 'short', T('Damit wir Ihr Feedback zuordnen können.', 'So we can match your feedback.')),
          q('umfrage', 'zufriedenheit', true, 'choice'),
          q('umfrage', 'module', false, 'checkboxes'),
          q('umfrage', 'empfehlung', true, 'choice'),
        ],
      },
      {
        id: ctx.ids.uuid('tpd:form-section:umfrage:2'),
        kind: 'questions',
        title: ctx.text(T('Verbesserungen', 'Improvements')),
        description: '',
        questions: [q('umfrage', 'vorschlag', false, 'paragraph'), q('umfrage', 'kontakt', false, null)],
      },
    ],
    responses: SURVEY_ROWS.map((_row, index) => ({
      id: ctx.ids.uuid(`tpd:form-response:umfrage:${index}`),
      userId: null,
      row: survey.row('antworten', index),
      submittedAt: ctx.at({ days: -Math.max(0, 20 - index) }),
      updatedAt: ctx.at({ days: -Math.max(0, 20 - index) }),
    })),
    created: -21,
  });

  // Sign-up: Weihnachtsfeier 2026.
  const attendees = onePerPerson<[string, string, string, DemoText]>([
    ['max', 'mit', 'fleisch', T('', '')],
    ['sophie', 'ja', 'vegetarisch', T('', '')],
    ['jonas', 'mit', 'fleisch', T('Begleitung: Martina', 'Plus-one: Martina')],
    ['anna', 'ja', 'vegan', T('Laktoseintoleranz', 'Lactose intolerance')],
    ['katharina', 'ja', 'vegetarisch', T('', '')],
    ['david', 'nein', 'fleisch', T('Bin zu der Zeit in Brno.', 'I will be in Brno then.')],
    ['elif', 'ja', 'vegetarisch', T('Nussallergie', 'Nut allergy')],
    ['tobias', 'mit', 'fleisch', T('', '')],
    ['miriam', 'ja', 'vegan', T('', '')],
  ]);
  const signupSpec: DbSpec = {
    key: 'weihnachtsfeier',
    name: T('Weihnachtsfeier 2026 – Anmeldung', 'Christmas party 2026 – sign-up'),
    owner: 'miriam',
    created: -9,
    tables: [
      {
        key: 'antworten',
        name: T('Antworten', 'Responses'),
        columns: [
          { key: 'person', name: T('Antwort von', 'Respondent'), type: 'person' },
          { key: 'teilnahme', name: T('Nehmen Sie teil?', 'Will you attend?'), type: 'select', options: [{ key: 'ja', label: T('Ja', 'Yes'), color: 'green' }, { key: 'mit', label: T('Ja, mit Begleitung', 'Yes, with a plus-one'), color: 'teal' }, { key: 'nein', label: T('Nein', 'No'), color: 'red' }] },
          { key: 'essen', name: T('Menüwahl', 'Menu choice'), type: 'select', options: [{ key: 'fleisch', label: T('Tafelspitz', 'Tafelspitz (beef)'), color: 'amber' }, { key: 'vegetarisch', label: T('Kaspressknödel (vegetarisch)', 'Cheese dumplings (vegetarian)'), color: 'green' }, { key: 'vegan', label: T('Linsen-Curry (vegan)', 'Lentil curry (vegan)'), color: 'teal' }] },
          { key: 'hinweise', name: T('Allergien oder Hinweise', 'Allergies or notes'), type: 'text' },
          { key: 'eingereicht', name: T('Eingereicht', 'Submitted'), type: 'date' },
        ],
        rows: attendees.map(([who, attend, food, note], index) => ({ person: { person: who }, teilnahme: { opt: attend }, essen: { opt: food }, hinweise: note.de ? note : null, eingereicht: { date: -Math.max(0, 8 - index) } })),
        views: [{ key: 'alle', name: T('Alle Anmeldungen', 'All sign-ups'), kind: 'table' }],
      },
    ],
  };
  const signup = writeDatabase(world, ctx, signupSpec);
  const sq = (key: string, required: boolean, widget: string | null) => ({ id: ctx.ids.uuid(`tpd:form-question:feier:${key}`), column: signup.column('antworten', key), helpText: '', required, widget });
  writeForm(world, ctx, {
    id: ctx.ids.uuid('tpd:form:weihnachtsfeier'),
    databaseId: signup.db,
    tableId: signup.table('antworten'),
    name: ctx.text(signupSpec.name),
    description: ctx.text(T('Am Freitag, 18. Dezember, ab 18:00 Uhr im Heurigen „Zum Weinberg“ in Wien-Grinzing. Bitte melden Sie sich bis 10. Dezember an.', 'Friday, 18 December, from 6 pm at the “Zum Weinberg” wine tavern in Vienna-Grinzing. Please sign up by 10 December.')),
    ownerId: personId('miriam'),
    anonymous: false,
    audience: 'members',
    closesAt: dayAt(ctx.now, 11),
    confirmationMessage: ctx.text(T('Danke für Ihre Anmeldung – wir freuen uns auf Sie!', 'Thanks for signing up – we look forward to seeing you!')),
    status: 'open',
    responsesVisible: true,
    tallyVisible: true,
    accentColor: '#b5332e',
    isHiddenInDrive: false,
    respondentColumnId: signup.column('antworten', 'person'),
    submittedColumnId: signup.column('antworten', 'eingereicht'),
    sections: [{ id: ctx.ids.uuid('tpd:form-section:feier:1'), kind: 'questions', title: '', description: '', questions: [sq('teilnahme', true, 'choice'), sq('essen', true, 'choice'), sq('hinweise', false, 'paragraph')] }],
    responses: attendees.map(([who], index) => ({ id: ctx.ids.uuid(`tpd:form-response:feier:${index}`), userId: personId(who), row: signup.row('antworten', index), submittedAt: ctx.at({ days: -Math.max(0, 8 - index) }), updatedAt: ctx.at({ days: -Math.max(0, 8 - index) }) })),
    created: -9,
  });

  // Request form: time off, answered by the team and approved by HR.
  const requests = onePerPerson<[string, string, number, number, string, DemoText]>([
    [
      'jonas',
      'urlaub',
      21,
      32,
      'max',
      T('Skiurlaub in Saalbach.', 'Skiing holiday in Saalbach.'),
    ],
    [
      'sophie',
      'zeitausgleich',
      9,
      9,
      'anna',
      T('Überstunden aus dem Release 4.3.', 'Overtime from release 4.3.'),
    ],
    ['elif', 'urlaub', 44, 53, 'katharina', T('', '')],
    [
      'tobias',
      'sonderurlaub',
      16,
      17,
      'jonas',
      T('Umzug in die neue Wohnung.', 'Moving to the new flat.'),
    ],
    [
      'anna',
      'urlaub',
      60,
      74,
      'lena',
      T(
        'Elternzeit-Übergang, bitte mit Lena abstimmen.',
        'Parental leave handover, please align with Lena.'
      ),
    ],
  ]);
  const leaveSpec: DbSpec = {
    key: 'urlaubsantrag',
    name: T('Urlaubsantrag 2027', 'Time-off request 2027'),
    owner: 'miriam',
    created: -30,
    tables: [
      {
        key: 'antworten',
        name: T('Antworten', 'Responses'),
        columns: [
          {
            key: 'person',
            name: T('Antrag von', 'Requested by'),
            type: 'person',
          },
          {
            key: 'art',
            name: T('Art der Abwesenheit', 'Type of absence'),
            type: 'select',
            options: [
              { key: 'urlaub', label: T('Urlaub', 'Holiday'), color: 'green' },
              {
                key: 'zeitausgleich',
                label: T('Zeitausgleich', 'Time in lieu'),
                color: 'blue',
              },
              {
                key: 'sonderurlaub',
                label: T('Sonderurlaub', 'Special leave'),
                color: 'purple',
              },
            ],
          },
          { key: 'von', name: T('Erster Tag', 'First day'), type: 'date' },
          { key: 'bis', name: T('Letzter Tag', 'Last day'), type: 'date' },
          { key: 'vertretung', name: T('Vertretung', 'Cover'), type: 'person' },
          { key: 'anmerkung', name: T('Anmerkung', 'Note'), type: 'text' },
          {
            key: 'status',
            name: T('Status', 'Status'),
            type: 'select',
            options: [
              { key: 'offen', label: T('Offen', 'Open'), color: 'amber' },
              {
                key: 'genehmigt',
                label: T('Genehmigt', 'Approved'),
                color: 'green',
              },
            ],
          },
          {
            key: 'eingereicht',
            name: T('Eingereicht', 'Submitted'),
            type: 'date',
          },
        ],
        rows: requests.map(([who, kind, from, to, cover, note], index) => ({
          person: { person: who },
          art: { opt: kind },
          von: { date: from },
          bis: { date: to },
          vertretung: { person: cover },
          anmerkung: note.de ? note : null,
          status: { opt: index < 3 ? 'genehmigt' : 'offen' },
          eingereicht: { date: -Math.max(0, 12 - index * 3) },
        })),
        views: [
          {
            key: 'alle',
            name: T('Alle Anträge', 'All requests'),
            kind: 'table',
            sort: [{ column: 'von', direction: 'ascending' }],
          },
          {
            key: 'status',
            name: T('Nach Status', 'By status'),
            kind: 'board',
            groupBy: 'status',
            cardFields: ['art', 'von', 'bis'],
          },
        ],
      },
    ],
  };
  const leave = writeDatabase(world, ctx, leaveSpec);
  const lq = (
    key: string,
    required: boolean,
    widget: string | null,
    help: DemoText = T('', '')
  ) => ({
    id: ctx.ids.uuid(`tpd:form-question:urlaub:${key}`),
    column: leave.column('antworten', key),
    helpText: ctx.text(help),
    required,
    widget,
  });
  writeForm(world, ctx, {
    id: ctx.ids.uuid('tpd:form:urlaubsantrag'),
    databaseId: leave.db,
    tableId: leave.table('antworten'),
    name: ctx.text(leaveSpec.name),
    description: ctx.text(
      T(
        'Bitte beantragen Sie Abwesenheiten mindestens zwei Wochen im Voraus. Die Personalabteilung bestätigt jeden Antrag per E-Mail.',
        'Please request time off at least two weeks ahead. HR confirms every request by email.'
      )
    ),
    ownerId: personId('miriam'),
    anonymous: false,
    audience: 'members',
    closesAt: null,
    confirmationMessage: ctx.text(
      T(
        'Danke! Ihr Antrag ist eingegangen, die Personalabteilung meldet sich innerhalb von zwei Werktagen.',
        'Thanks! Your request has arrived; HR will get back to you within two working days.'
      )
    ),
    status: 'open',
    responsesVisible: false,
    tallyVisible: false,
    accentColor: '#2f7d4f',
    isHiddenInDrive: false,
    respondentColumnId: leave.column('antworten', 'person'),
    submittedColumnId: leave.column('antworten', 'eingereicht'),
    sections: [
      {
        id: ctx.ids.uuid('tpd:form-section:urlaub:1'),
        kind: 'questions',
        title: ctx.text(T('Zeitraum', 'Dates')),
        description: '',
        questions: [
          lq('art', true, 'choice'),
          lq('von', true, 'date'),
          lq('bis', true, 'date'),
        ],
      },
      {
        id: ctx.ids.uuid('tpd:form-section:urlaub:2'),
        kind: 'questions',
        title: ctx.text(T('Übergabe', 'Handover')),
        description: '',
        questions: [
          lq(
            'anmerkung',
            false,
            'paragraph',
            T(
              'Wer übernimmt Ihre Termine und offenen Aufgaben?',
              'Who covers your meetings and open tasks?'
            )
          ),
        ],
      },
    ],
    responses: requests.map(([who], index) => ({
      id: ctx.ids.uuid(`tpd:form-response:urlaub:${index}`),
      userId: personId(who),
      row: leave.row('antworten', index),
      submittedAt: ctx.at({ days: -Math.max(0, 12 - index * 3) }),
      updatedAt: ctx.at({ days: -Math.max(0, 12 - index * 3) }),
    })),
    created: -30,
  });

  // Channel poll: which date for the Christmas party.
  const votes = onePerPerson<[string, string]>([['max', 'fr19'], ['sophie', 'do18'], ['jonas', 'fr19'], ['anna', 'fr19'], ['katharina', 'do18'], ['elif', 'fr19'], ['tobias', 'fr12'], ['felix', 'fr19']]);
  const pollSpec: DbSpec = {
    key: 'umfrage-termin',
    name: T('Weihnachtsfeier: Welcher Termin passt Ihnen?', 'Christmas party: which date suits you?'),
    owner: 'miriam',
    created: -14,
    tables: [
      {
        key: 'antworten',
        name: T('Antworten', 'Responses'),
        columns: [
          { key: 'termin', name: T('Weihnachtsfeier: Welcher Termin passt Ihnen?', 'Christmas party: which date suits you?'), type: 'select', options: [{ key: 'fr12', label: T('Freitag, 12. Dezember', 'Friday, 12 December'), color: 'blue' }, { key: 'do18', label: T('Donnerstag, 18. Dezember', 'Thursday, 18 December'), color: 'purple' }, { key: 'fr19', label: T('Freitag, 19. Dezember', 'Friday, 19 December'), color: 'green' }] },
          { key: 'person', name: T('Antwort von', 'Respondent'), type: 'person' },
        ],
        rows: votes.map(([who, choice]) => ({ termin: { opt: choice }, person: { person: who } })),
        views: [{ key: 'alle', name: T('Stimmen', 'Votes'), kind: 'table' }],
      },
    ],
  };
  const poll = writeDatabase(world, ctx, pollSpec);
  writeForm(world, ctx, {
    id: ctx.ids.uuid('tpd:form:poll-weihnachtsfeier'),
    databaseId: poll.db,
    tableId: poll.table('antworten'),
    name: ctx.text(pollSpec.name),
    description: '',
    ownerId: personId('miriam'),
    anonymous: false,
    audience: 'members',
    closesAt: null,
    confirmationMessage: '',
    status: 'open',
    responsesVisible: true,
    tallyVisible: true,
    accentColor: null,
    isHiddenInDrive: true,
    respondentColumnId: poll.column('antworten', 'person'),
    submittedColumnId: null,
    poll: true,
    sections: [{ id: ctx.ids.uuid('tpd:form-section:poll:1'), kind: 'questions', title: '', description: '', questions: [{ id: ctx.ids.uuid('tpd:form-question:poll:termin'), column: poll.column('antworten', 'termin'), helpText: '', required: true, widget: 'choice' }] }],
    responses: votes.map(([who], index) => ({ id: ctx.ids.uuid(`tpd:form-response:poll:${index}`), userId: personId(who), row: poll.row('antworten', index), submittedAt: ctx.at({ days: -13 + index }), updatedAt: ctx.at({ days: -13 + index }) })),
    created: -14,
  });
}

// --- imports ---------------------------------------------------------------------------------

export function seedImports(world: DemoWorld, ctx: DemoSeedContext) {
  const viewer = ctx.people[0]!.userId;
  const rows: Record<string, ImportEntityRow> = {};
  const linear: [string, DemoText, string, string][] = [
    ['ALB-201', T('Exportdialog: Spaltenauswahl merken', 'Export dialog: remember the column selection'), 'Todo', 'medium'],
    ['ALB-204', T('Push-Benachrichtigung bei neuen Einsätzen', 'Push notification for new jobs'), 'Backlog', 'high'],
    ['ALB-207', T('Dunkelmodus für die Techniker-App', 'Dark mode for the technician app'), 'Backlog', 'low'],
    ['ALB-212', T('Bulk-Bearbeitung von Wartungsterminen', 'Bulk edit maintenance dates'), 'Todo', 'medium'],
    ['ALB-215', T('Fehler: Doppelte Kunden beim CSV-Import', 'Bug: duplicate customers on CSV import'), 'In Progress', 'urgent'],
  ];
  linear.forEach(([identifier, title, statusName, priority], index) => {
    const id = ctx.ids.uuid(`tpd:import:linear:${identifier}`);
    rows[id] = {
      id, user_id: viewer, team_id: null, source: 'linear', kind: 'issue', foreign_id: identifier, parent_id: null, review_id: null,
      status: 'staged', initiator: 'manual',
      metadata: { identifier, title: ctx.text(title), status: statusName, priority, assignee: 'David Novak', assignee_email: 'david.novak@alpenblick.example', url: `https://linear.example/alpenblick/issue/${identifier}` },
      entity_id: null, entity_type: null, last_error: null,
      created_at: ctx.at({ hours: -3 - index }), updated_at: ctx.at({ hours: -3 - index }),
    };
  });
  // Already imported Linear issues are the seeded tasks of Release 4.3.
  ['r43-pg17', 'r43-bug-pdf', 'r43-perf', 'r43-audit'].forEach((key, index) => {
    const id = ctx.ids.uuid(`tpd:import:linear:done:${key}`);
    const task = TASKS.find((candidate) => candidate.key === key)!;
    rows[id] = {
      id, user_id: viewer, team_id: null, source: 'linear', kind: 'issue', foreign_id: `ALB-1${70 + index}`, parent_id: null, review_id: null,
      status: 'imported', initiator: 'onboarding',
      metadata: { identifier: `ALB-1${70 + index}`, title: ctx.text(task.t), status: 'Todo', priority: 'medium' },
      entity_id: ctx.ids.uuid(`tpd:task:${key}`), entity_type: 'document', last_error: null,
      created_at: ctx.at({ days: -30 }), updated_at: ctx.at({ days: -30 }),
    };
  });
  const notion: [string, DemoText][] = [
    ['wiki-onboarding', T('Wiki: Onboarding neue Mitarbeitende', 'Wiki: onboarding new staff')],
    ['wiki-reisekosten', T('Reisekostenrichtlinie', 'Travel expense policy')],
    ['wiki-urlaub', T('Urlaubsregelung 2027', 'Leave policy 2027')],
  ];
  notion.forEach(([key, title]) => {
    const id = ctx.ids.uuid(`tpd:import:notion:${key}`);
    rows[id] = {
      id, user_id: viewer, team_id: null, source: 'notion', kind: 'page', foreign_id: key, parent_id: null, review_id: null,
      status: 'imported', initiator: 'onboarding', metadata: { title: ctx.text(title), url: `https://notion.example/alpenblick/${key}` },
      entity_id: null, entity_type: 'document', last_error: null, created_at: ctx.at({ days: -40 }), updated_at: ctx.at({ days: -40 }),
    };
  });
  world.tables[TPD.importEntities] = rows;
  const runRows: Record<string, ImportRunRow> = {
    [ctx.ids.uuid('tpd:import-run:linear')]: { id: ctx.ids.uuid('tpd:import-run:linear'), source: 'linear', status: 'ready', scanned: 5, updated_at: ctx.at({ hours: -3 }) },
    [ctx.ids.uuid('tpd:import-run:notion')]: { id: ctx.ids.uuid('tpd:import-run:notion'), source: 'notion', status: 'completed', scanned: 46, updated_at: ctx.at({ days: -40 }) },
  };
  world.tables[TPD.importRuns] = runRows;
  world.kv[TPD_KV.workspaceImports] = {
    notion: { status: 'completed', copy: 40, dataSources: 2, databaseRows: 64, databases: 2, documents: 40, hand: 1, imported: 42, pages: 46, skip: 3, taskRows: 0, tasks: 0, waiting: 0, writing: 0, onTeam: true, sharedWithTeam: 42 },
    linear: { status: 'ready', copy: 5, dataSources: 0, databaseRows: 0, databases: 0, documents: 0, hand: 0, imported: 4, pages: 0, skip: 0, taskRows: 5, tasks: 5, waiting: 5, writing: 0, issues: 9, projects: 1 },
  };
  // The Slack export the team moved over two months ago: six channels, 1,840
  // messages, each bound to the demo channel of the same name.
  const slackChannels: [string, string, number, number][] = [
    ['C01ALLGEMEIN', 'allgemein', 520, 148],
    ['C02VERTRIEB', 'vertrieb', 410, 96],
    ['C03PRODUKT', 'produkt', 305, 71],
    ['C04ENTWICKLUNG', 'entwicklung', 380, 64],
    ['C05SUPPORT', 'support', 165, 22],
    ['C06KAFFEEKUECHE', 'kaffeekueche', 60, 87],
  ];
  const slackJob: SlackJob = {
    id: ctx.ids.uuid('tpd:slack-import:1'),
    teamId: ctx.ids.uuid(`team:${ctx.team.key}`),
    status: 'completed',
    createdAt: ctx.at({ days: -60 }),
    updatedAt: ctx.at({ days: -60 }),
    fileName: 'alpenblick-slack-export.zip',
    includeMessageHistory: true,
    sourceId: 'T04ALPENBLICK',
    conversations: slackChannels.map(([slackChannelId, key, messages, reactions]) => ({
      slackChannelId,
      name: key,
      kind: 'public_channel',
      archived: false,
      channelId: ctx.ids.uuid(`channel:${key}`),
      messages,
      reactions,
    })),
    revision: 3,
  };
  world.tables[TPD.slackImports] = { [slackJob.id]: slackJob };
}

export function seedExtras(world: DemoWorld, ctx: DemoSeedContext): void {
  seedPullRequests(world, ctx);
  seedTime(world, ctx);
  seedForms(world, ctx);
  seedImports(world, ctx);
}

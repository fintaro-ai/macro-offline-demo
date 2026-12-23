/** Counts for one private dashboard revision. Never send source rows, names,
 * subjects, notes, document IDs or user-provided labels to an HTML artifact. */

import {
  allDocuments,
  type DriveDocumentRow,
  documentAccess,
} from '@app/demo/handlers/storage-drive-projects/model';
import { ARTIFACT_FILE_TYPES } from '@app/features/artifacts/core/artifact';
import { packetStatus } from '@app/features/contracts/core/status';
import { PROPERTY_OPTION_IDS } from '@property/constants';
import type { DemoCtx } from '../../../runtime/router';
import { DEMO_VIEWER } from '../../../seed/world';
import type { RoutineRow } from '../../ai-agents-routines-search/routines/routines';
import {
  type SessionRow,
  TABLES,
} from '../../ai-agents-routines-search/shared/tables';
import { currentUser, memberId, teamMembers, teamOf } from '../../auth/model';
import {
  occurrencesOf,
  timingStartMs,
  timingToEventTime,
  viewerEvents,
} from '../../calendar-contacts-crm/calendar/model';
import {
  CRM_TEAM_ID,
  liveCompanies,
} from '../../calendar-contacts-crm/crm/model';
import type {
  BookingRow,
  SCHEDULING_TABLES,
} from '../../calendar-contacts-crm/scheduling/model';
import { viewerOf } from '../../calendar-contacts-crm/shared/people';
import {
  addDays,
  daysBetween,
  isoDate,
  localToUtcMs,
  todayIn,
  utcToLocal,
} from '../../calendar-contacts-crm/shared/time';
import {
  COMMS_KV,
  commsTables,
  isParticipant,
} from '../../channels-calls-notifications/model';
import type {
  CONTRACTS_TABLES,
  ContractPacketRow,
} from '../../contracts/model';
import {
  deriveThread,
  isMemberOfView,
  previewMessage,
  visibleThreads,
} from '../../email/model';
import { DB } from '../../tasks-projects-databases/databases-model';
import type { FormRow } from '../../tasks-projects-databases/forms';
import { initiativesTable } from '../../tasks-projects-databases/initiatives-model';
import { SYS, TPD } from '../../tasks-projects-databases/model';
import {
  valueOf as propertyValue,
  referenceIds,
  selectIds,
} from '../../tasks-projects-databases/properties';
import { pullRequestsTable } from '../../tasks-projects-databases/reviews-model';
import type { TaskRow } from '../../tasks-projects-databases/tasks';

import {
  type ModuleMetric,
  RECORD_MODULE_IDS,
} from '../generate/artifacts/dashboard-catalog';

// Keep signing side effects and browser-only meeting URL imports out of the
// document handler. Renaming a table still fails type checking.
const PACKETS: typeof CONTRACTS_TABLES.packets = 'contracts_packets';
const BOOKINGS: typeof SCHEDULING_TABLES.bookings = 'sched_bookings';

type ModuleContext = Pick<DemoCtx, 'store' | 'locale' | 'now'>;
type ModuleRecord = {
  id: string;
  title: string;
  bucket: number;
  subtitle?: string;
  // A moved calendar instance keeps its original key but needs its actual
  // time for the native calendar to find it in the right date range.
  occurrenceKey?: string;
  time?: ReturnType<typeof timingToEventTime>;
};

/** Native dialog only. Re-evaluate the active viewer's access on every read.
 * The rows never become properties of a metric or a dashboard revision. */
export function moduleRecords(
  ctx: ModuleContext,
  viewer: string,
  id: string
): { metric: ModuleMetric; rows: ModuleRecord[] } | undefined {
  if (
    !RECORD_MODULE_IDS.some((supported) => supported === id) ||
    currentUser(ctx)?.id !== viewer
  )
    return;
  const rows: ModuleRecord[] = [];
  const metric = readMetrics(ctx, viewer, [id], rows)[id];
  if (!metric?.labels.length) return;
  return { metric, rows };
}

export function moduleMetrics(
  ctx: ModuleContext,
  viewer: string,
  ids: readonly string[]
): Record<string, ModuleMetric> {
  return readMetrics(ctx, viewer, ids);
}

function readMetrics(
  ctx: ModuleContext,
  viewer: string,
  ids: readonly string[],
  records?: ModuleRecord[]
): Record<string, ModuleMetric> {
  const { store, locale } = ctx;
  const result: Record<string, ModuleMetric> = {};
  if (!viewer || !store.session.signedIn || store.session.userId !== viewer)
    return result;

  const t = (de: string, en: string) => (locale === 'de' ? de : en);
  const team = () => teamOf(store, viewer);
  const titleNumber = new Intl.NumberFormat(t('de-AT', 'en-GB'));
  const unavailable = (note: string): ModuleMetric => ({
    labels: [],
    values: [],
    note,
    value: '–',
  });
  const denied = () =>
    unavailable(t('Kein Zugriff auf dieses Modul', 'No access to this module'));

  // Categories form a partition so the total always agrees with the table.
  function counts(
    note: string,
    labels: string[],
    buckets: number[]
  ): ModuleMetric {
    const values = labels.map(() => 0);
    for (const index of buckets) values[index] += 1;
    return { labels, values, note, value: titleNumber.format(buckets.length) };
  }

  let files: DriveDocumentRow[] | undefined;
  function drive() {
    files ??= allDocuments(store).filter(
      (row) =>
        !row.deletedAt &&
        !row.isEmailAttachment &&
        row.subType !== 'task' &&
        Boolean(documentAccess(store, row, viewer))
    );
    return files;
  }

  function metric(id: string): ModuleMetric | undefined {
    switch (id) {
      case 'mail': {
        const buckets: number[] = [];
        for (const { thread, shared } of visibleThreads(store, viewer)) {
          if (shared || thread.ownerId !== viewer || !thread.inboxVisible)
            continue;
          const facts = deriveThread(store, thread);
          if (!isMemberOfView('INBOX', thread, facts)) continue;
          const bucket = facts.isRead ? 1 : 0;
          buckets.push(bucket);
          if (records) {
            const message = previewMessage('INBOX', facts);
            const subject =
              message?.linkId === thread.linkId && message.subject?.trim();
            records.push({
              id: thread.id,
              title: subject || t('Ohne Betreff', 'No subject'),
              bucket,
            });
          }
        }
        return counts(
          t(
            'Konversationen in meinem Posteingang',
            'Conversations in my inbox'
          ),
          [t('Ungelesen', 'Unread'), t('Gelesen', 'Read')],
          buckets
        );
      }
      case 'tasks': {
        const teamId = team()?.id;
        const tasks = store
          .table<TaskRow>(TPD.tasks)
          .list(
            (row) =>
              !row.deletedAt &&
              (!row.teamId || row.teamId === teamId) &&
              (row.ownerId === viewer ||
                referenceIds(
                  propertyValue(store, row.id, SYS.ASSIGNEES)
                ).includes(viewer))
          );
        const status = PROPERTY_OPTION_IDS.STATUS;
        const bucketFor = (task: TaskRow) => {
          switch (selectIds(propertyValue(store, task.id, SYS.STATUS))[0]) {
            case status.IN_PROGRESS:
              return 1;
            case status.IN_REVIEW:
              return 2;
            case status.COMPLETED:
              return 3;
            case status.CANCELED:
              return 4;
            default:
              return 0;
          }
        };
        return counts(
          t(
            'Von mir erstellt oder mir zugewiesen',
            'Created by me or assigned to me'
          ),
          [
            t('Offen', 'Open'),
            t('In Arbeit', 'In progress'),
            t('In Prüfung', 'In review'),
            t('Erledigt', 'Completed'),
            t('Abgebrochen', 'Cancelled'),
          ],
          tasks.map((task) => {
            const bucket = bucketFor(task);
            records?.push({
              id: task.id,
              title: task.name?.trim() || t('Ohne Titel', 'Untitled'),
              bucket,
            });
            return bucket;
          })
        );
      }
      case 'calendar': {
        const person = viewerOf(store);
        if (!person || person.userId !== viewer) return denied();
        const today = todayIn(ctx.now());
        // Calendar days in Vienna, including DST and shifted series exceptions.
        const from = localToUtcMs(today, '00:00');
        const until = localToUtcMs(addDays(today, 7), '00:00');
        const buckets: number[] = [];
        for (const event of viewerEvents(store, person)) {
          if (event.status === 'cancelled') continue;
          for (const instance of occurrencesOf(event, from, until)) {
            const start = timingStartMs(instance.timing);
            if (start < from || start >= until) continue;
            const local = utcToLocal(start);
            const bucket = daysBetween(today, local.day);
            buckets.push(bucket);
            records?.push({
              id: event.id,
              occurrenceKey: instance.key,
              time: timingToEventTime(instance.timing),
              title:
                (instance.exception?.title ?? event.title)?.trim() ||
                t('Ohne Titel', 'Untitled'),
              subtitle: instance.timing.allDay
                ? t('Ganztägig', 'All day')
                : local.time,
              bucket,
            });
          }
        }
        records?.sort((a, b) => {
          if (a.bucket !== b.bucket) return a.bucket - b.bucket;
          const startA = a.time?.kind === 'timed' ? a.time.startsAt : '';
          const startB = b.time?.kind === 'timed' ? b.time.startsAt : '';
          return startA.localeCompare(startB);
        });
        return counts(
          t(
            'Beginn ab heute · 7 Tage in Wien',
            'Starting today · 7 days in Vienna'
          ),
          Array.from({ length: 7 }, (_, i) => {
            const [, month, day] = isoDate(addDays(today, i)).split('-');
            return t(day + '.' + month + '.', day + '/' + month);
          }),
          buckets
        );
      }
      case 'channels': {
        const rows = commsTables(store).channels.list(
          (row) => !row.deletedAt && isParticipant(row, viewer)
        );
        return counts(
          t(
            'Chats und Kanäle, in denen ich Mitglied bin',
            'Chats and channels I belong to'
          ),
          [
            t('Direkt', 'Direct'),
            t('Privat', 'Private'),
            'Team',
            t('Öffentlich', 'Public'),
          ],
          rows.map(
            (row) =>
              ({ direct_message: 0, private: 1, team: 2, public: 3 })[
                row.channelType
              ]
          )
        );
      }
      case 'calls': {
        const buckets: number[] = [];
        for (const call of commsTables(store).calls.list(
          (row) => !row.unlisted
        )) {
          const joined = call.participants.some((p) => p.userId === viewer);
          if (!joined && !call.invitees.includes(viewer)) continue;
          buckets.push(call.isActive ? 0 : joined ? 1 : 2);
        }
        return counts(
          t(
            'Anrufe mit Teilnahme oder Einladung',
            'Calls I joined or was invited to'
          ),
          [
            t('Laufend', 'Live'),
            t('Teilgenommen', 'Attended'),
            t('Verpasst', 'Missed'),
          ],
          buckets
        );
      }
      case 'documents':
        return counts(
          t(
            'Sichtbare Dateien ohne E-Mail-Anhänge',
            'Visible files excluding email attachments'
          ),
          [
            t('Notizen', 'Notes'),
            'PDF',
            'Office',
            'Canvas',
            t('Versionierte Artefakte', 'Versioned artifacts'),
            t('Weitere', 'Other'),
          ],
          drive().map((row) => {
            switch (row.fileType?.toLowerCase()) {
              case 'md':
                return 0;
              case 'pdf':
                return 1;
              case 'docx':
              case 'xlsx':
              case 'pptx':
              case 'spreadsheet':
                return 2;
              case 'canvas':
                return 3;
              case 'artifact':
                return 4;
              default:
                return 5;
            }
          })
        );
      case 'companies': {
        const workspace = team();
        if (
          workspace?.id !== CRM_TEAM_ID ||
          !workspace.crm_enabled ||
          !teamMembers(store).get(memberId(workspace.id, viewer))?.crm_access
        )
          return denied();
        const rows = liveCompanies(store).filter(
          (row) => row.teamId === workspace.id && !row.hidden
        );
        return counts(
          t('Aktive Firmen nach Land', 'Active companies by country'),
          [
            t('Österreich', 'Austria'),
            t('Deutschland', 'Germany'),
            t('Schweiz', 'Switzerland'),
            t('Weitere', 'Other'),
          ],
          rows.map((row) => {
            const bucket =
              row.country === 'AT'
                ? 0
                : row.country === 'DE'
                  ? 1
                  : row.country === 'CH'
                    ? 2
                    : 3;
            records?.push({
              id: row.id,
              title: row.name?.trim() || t('Ohne Namen', 'Unnamed'),
              bucket,
            });
            return bucket;
          })
        );
      }
      case 'reviews': {
        // The demo review feed belongs to the single seeded workspace.
        if (team()?.id !== CRM_TEAM_ID) return denied();
        return counts(
          t('Pull Requests des Teams', 'Team pull requests'),
          [
            t('Entwurf', 'Draft'),
            t('Offen', 'Open'),
            t('Integriert', 'Merged'),
            t('Geschlossen', 'Closed'),
          ],
          pullRequestsTable(store)
            .list()
            .map((row) =>
              row.status === 'merged'
                ? 2
                : row.status === 'closed'
                  ? 3
                  : row.draft
                    ? 0
                    : 1
            )
        );
      }
      case 'notifications': {
        const rows = commsTables(store).notifications.list(
          (row) =>
            row.userId === viewer && !row.clearedBy && row.state !== 'DONE'
        );
        return counts(
          t(
            'Offene Mitteilungen aus Chats und Anrufen',
            'Open chat and call notifications'
          ),
          [t('Neu', 'Unseen'), t('Gesehen', 'Seen')],
          rows.map((row) => (row.state === 'UNSEEN' ? 0 : 1))
        );
      }
      case 'external': {
        // This demo has a single linked account. Its chat rows have no owner field.
        if (viewer !== DEMO_VIEWER.userId) return denied();
        if (
          store.kv.get<{ status: string }>(COMMS_KV.whatsappAccount)?.status !==
          'connected'
        )
          return unavailable(
            t('Messenger ist nicht verbunden', 'Messenger is disconnected')
          );
        const chats = commsTables(store).externalChats.list(
          (row) => !row.deletedAt
        );
        return counts(
          t('WhatsApp-Chats nach Lesestatus', 'WhatsApp chats by read status'),
          [t('Ungelesen', 'Unread'), t('Gelesen', 'Read')],
          chats.map((row) => (row.unreadCount > 0 ? 0 : 1))
        );
      }
      case 'contracts': {
        if (currentUser(ctx)?.id !== viewer) return denied();
        // Reuse the read-only lifecycle calculation, never the sender route
        // that may also issue reminders or persist a new event on expiry.
        const now = ctx.now().toISOString();
        const packets = store
          .table<ContractPacketRow>(PACKETS)
          .list((row) => row.ownerId === viewer);
        return counts(
          t(
            'Eigene Verträge nach Signaturstatus',
            'My contracts by signing status'
          ),
          [
            t('Entwurf', 'Draft'),
            t('Versendet', 'Sent'),
            t('Teils signiert', 'Partly signed'),
            t('Signiert', 'Signed'),
            t('Abgelehnt', 'Declined'),
            t('Widerrufen', 'Voided'),
            t('Abgelaufen', 'Expired'),
          ],
          packets.map(
            (row) =>
              ({
                draft: 0,
                sent: 1,
                partially_signed: 2,
                signed: 3,
                declined: 4,
                voided: 5,
                expired: 6,
              })[packetStatus(row.packet, now)]
          )
        );
      }
      case 'routines': {
        const routines = store
          .table<RoutineRow>(TABLES.routines)
          .list((row) => !row.deletedAt && row.owner === viewer);
        return counts(
          t('Meine Routinen nach Status', 'My routines by status'),
          [t('Aktiv', 'Enabled'), t('Pausiert', 'Paused')],
          routines.map((row) => (row.enabled ? 0 : 1))
        );
      }
      case 'tasks-projects': {
        const teamId = team()?.id;
        const buckets: number[] = [];
        // Match initiatives.descriptionAccess without importing its route
        // registrations. Membership wins over a broader sharing rule.
        const readable = new Set(['OWNER', 'EDIT', 'COMMENT', 'VIEW', 'READ']);
        for (const project of initiativesTable(store).list(
          (row) => !row.deletedAt
        )) {
          if (project.ownerId === viewer) buckets.push(0);
          else if (project.memberIds.includes(viewer)) buckets.push(1);
          else {
            const sameTeam =
              teamId && teamOf(store, project.ownerId)?.id === teamId;
            const viaTeam = sameTeam && project.share.teamShareAccessLevel;
            const viaLink =
              project.share.linkShare === 'PUBLIC' &&
              project.share.linkShareAccessLevel;
            const level = viaTeam || viaLink;
            if (level && readable.has(level)) buckets.push(2);
          }
        }
        return counts(
          t('Sichtbare Projekte nach Zugriff', 'Visible projects by access'),
          [
            t('Eigene', 'Mine'),
            t('Mitglied', 'Member'),
            t('Freigegeben', 'Shared'),
          ],
          buckets
        );
      }
      case 'artifacts': {
        // Agenten → Artefakte is the HTML document list. Versioned dashboard
        // documents have their own file type and must not inflate this count.
        const pages = drive().filter((row) =>
          ARTIFACT_FILE_TYPES.some(
            (type) => type === row.fileType?.toLowerCase()
          )
        );
        return counts(
          t(
            'HTML-Seiten unter Agenten › Artefakte',
            'HTML pages under Agents › Artifacts'
          ),
          [t('Eigene', 'Mine'), t('Geteilt', 'Shared')],
          pages.map((row) => (row.ownerId === viewer ? 0 : 1))
        );
      }
      case 'agents': {
        const sessions = store
          .table<SessionRow>(TABLES.sessions)
          .list(
            (row) =>
              row.ownerId === viewer &&
              row.visibility === 'LISTED' &&
              !row.deletedAt &&
              !row.archivedAt
          );
        return counts(
          t(
            'Meine sichtbaren Agenten-Chats nach Ursprung',
            'My listed agent chats by origin'
          ),
          [
            t('Selbst gestartet', 'Started by me'),
            t('Agenten', 'Agents'),
            t('Routinen', 'Routines'),
          ],
          sessions.map((row) => ({ USER: 0, AGENT: 1, ROUTINE: 2 })[row.source])
        );
      }
      case 'booking-links': {
        const bookings = store
          .table<BookingRow>(BOOKINGS)
          .list((row) => row.hosts.includes(viewer));
        return counts(
          t('Buchungen, die ich betreue', 'Bookings I host'),
          [
            t('Bestätigt', 'Confirmed'),
            t('Ausstehend', 'Pending'),
            t('In Arbeit', 'Processing'),
            t('Storniert', 'Cancelled'),
            t('Fehlgeschlagen', 'Failed'),
          ],
          bookings.map(
            (row) =>
              ({
                confirmed: 0,
                pending: 1,
                processing: 2,
                cancelled: 3,
                failed: 4,
              })[row.status]
          )
        );
      }
      case 'drive-databases': {
        const member = team()?.id === CRM_TEAM_ID;
        const databases = DB.databases(store).list(
          (row) =>
            !row.trashedAt &&
            (row.ownerId === viewer || Boolean(member && row.teamAccess))
        );
        return counts(
          t('Datenbanken mit Zugriff', 'Accessible databases'),
          [t('Eigene', 'Mine'), t('Geteilt', 'Shared')],
          databases.map((row) => (row.ownerId === viewer ? 0 : 1))
        );
      }
      case 'drive-forms': {
        const forms = store
          .table<FormRow>(TPD.forms)
          .list(
            (row) =>
              row.ownerId === viewer &&
              !row.trashedAt &&
              !row.isHiddenInDrive &&
              !row.poll
          );
        return counts(
          t('Eigene Formulare in Drive', 'My forms in Drive'),
          [t('Offen', 'Open'), t('Geschlossen', 'Closed')],
          forms.map((row) => (row.status === 'open' ? 0 : 1))
        );
      }
      case 'drive-canvases':
        return counts(
          t('Sichtbare Canvas-Dateien', 'Visible canvas files'),
          [t('Eigene', 'Mine'), t('Geteilt', 'Shared')],
          drive()
            .filter((row) => row.fileType === 'canvas')
            .map((row) => (row.ownerId === viewer ? 0 : 1))
        );
      case 'drive-spreadsheets': {
        const sheets = drive().filter((row) =>
          ['spreadsheet', 'xlsx', 'xls', 'csv'].includes(row.fileType ?? '')
        );
        return counts(
          t('Tabellendateien nach Format', 'Spreadsheet files by format'),
          [t('Online-Tabellen', 'Online sheets'), 'Excel', 'CSV'],
          sheets.map((row) =>
            row.fileType === 'spreadsheet' ? 0 : row.fileType === 'csv' ? 2 : 1
          )
        );
      }
    }
  }

  for (const id of new Set(ids)) {
    const data = metric(id);
    if (data) result[id] = data;
  }
  return result;
}

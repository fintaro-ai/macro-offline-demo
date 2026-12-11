/**
 * Turns the route table into the pages the suite visits: every route gets
 * concrete URLs from the demo world (the seeded documents, tasks, projects,
 * channels, mail threads, events, companies, contacts, agents, routines, …),
 * the Settings tabs and the Branding Studio sections, or a stated reason why
 * it is not visited. A route with neither fails the suite (`unbound`).
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { DemoStart, DemoViewport } from '../../../src/demo/scripts/smoke';
import type { Locale } from './harness';
import { message } from './i18n-check';
import { type RouteDefinition, routeParamValues } from './route-table';

const WEB_ROOT = resolve(import.meta.dir, '../../..');

type Row = Record<string, string | number | boolean | null>;

/** One Soup entity as `window.__MACRO_DEMO__.entities()` lists it. */
export type EntitySummary = {
  entityType: string;
  typename: string;
  id: string;
  name: string;
  fileType: string | null;
  subType: string | null;
  deleted: boolean;
};

/** What the suite reads from the page before it builds its page list. */
export type WorldSnapshot = {
  tables: Record<string, Row[]>;
  kv: Record<string, unknown>;
  entities: EntitySummary[];
  userId: string;
};

export type PageCheck =
  /** Must show real content: the expected text, no error, no skeleton. */
  | 'content'
  /** Must not crash or leak; where it ends up is recorded, not judged. */
  | 'lenient'
  /** Must show the app's not-found view. */
  | 'not-found';

export type PageTarget = {
  /** The hash route, e.g. `/tasks/<id>`. */
  route: string;
  /** The route definition it exercises. */
  routeName: string;
  /** What kind of page it is, for the report's totals. */
  kind: string;
  check: PageCheck;
  /** At least one of these must be on the page (`content`). */
  expectAny?: string[];
  /** Loaded in a fresh page with this start instead of in-app navigation. */
  start?: DemoStart;
  /**
   * Loaded in a fresh page, as the link it is: a phone opens Settings from
   * a URL only when the app starts on it.
   */
  fresh?: boolean;
  /** Failure messages this page is right to show (a tab a phone has not). */
  mayShow?: string[];
  /** Why the check is lenient, or what the page is. */
  note?: string;
  /** Why the page's language is not checked (developer tools). */
  anyLanguage?: string;
  /**
   * The page may end on another route (a phone opens Settings as a sheet
   * over the app; an alias canonicalizes).
   */
  mayRedirect?: boolean;
};

export type SkippedRoute = {
  routeName: string;
  template: string;
  reason: string;
};

export type Plan = {
  targets: PageTarget[];
  skipped: SkippedRoute[];
  /** Routes with no binding and no reason: a suite failure. */
  unbound: string[];
};

export type PlanOptions = {
  locale: Locale;
  viewport: DemoViewport;
  /** At most this many detail pages per kind; all when undefined. */
  maxPerKind?: number;
};

// --- helpers ---------------------------------------------------------------

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** A name as a page shows it: its start, since long names are cut or wrapped. */
function shown(name: string): string {
  const clean = name.replace(/\s+/g, ' ').trim();
  return clean.length > 28 ? clean.slice(0, 28).trim() : clean;
}

function names(values: unknown[]): string[] {
  return [...new Set(values.map(text).filter(Boolean).map(shown))];
}

/** How Drive names a document's detail route (`driveDocumentRoute`). */
function driveType(fileType: string | null, subType: string | null): string {
  const key = subType ?? fileType ?? '';
  if (
    ['md', 'task', 'skill', 'snippet', 'canvas', 'pdf', 'spreadsheet'].includes(
      key
    )
  )
    return key;
  if (key === 'docx') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'].includes(key))
    return 'image';
  if (['mp4', 'mov', 'webm', 'mkv', 'm4v'].includes(key)) return 'video';
  if (
    [
      'ts',
      'tsx',
      'js',
      'py',
      'json',
      'csv',
      'rs',
      'sql',
      'yaml',
      'yml',
      'html',
      'css',
      'sh',
      'txt',
    ].includes(key)
  )
    return 'code';
  return 'unknown';
}

/** `SETTINGS_TAB_SLUGS` of `settingsTabsConfig.tsx`: tab name → URL slug. */
function settingsSlugs(): [tab: string, slug: string][] {
  const source = readFileSync(
    join(WEB_ROOT, 'src/lib/core/constant/settingsTabsConfig.tsx'),
    'utf8'
  );
  const start = source.indexOf('const SETTINGS_TAB_SLUGS');
  const body = source.slice(start, source.indexOf('};', start));
  return [...body.matchAll(/^\s+(?:'([^']+)'|(\w+)): '([^']+)',$/gm)].map(
    (match) => [(match[1] ?? match[2]) as string, match[3] as string]
  );
}

/** The Branding Studio's section ids (`studio/ui/section-list.ts`). */
function studioSections(): string[] {
  const source = readFileSync(
    join(WEB_ROOT, 'src/demo/studio/ui/section-list.ts'),
    'utf8'
  );
  // Sections are the `StudioSection` constants; the groups come after them.
  const sections = source.slice(
    0,
    source.indexOf('export const SECTION_GROUPS')
  );
  const ids = [
    ...sections.matchAll(/: StudioSection = \{\s*id: '([a-z-]+)'/g),
  ].map((match) => match[1] as string);
  return [...new Set(ids)];
}

/**
 * Settings tabs: the nav label that must show, and where the tab exists
 * (`useSettingsTabAvailable`). A tab that does not exist on a device opens
 * Account instead; the suite visits it leniently.
 */
const SETTINGS_TABS: Record<
  string,
  { label: string; desktop: boolean; phone: boolean; why?: string }
> = {
  Account: { label: 'settingsNav.tabAccount', desktop: true, phone: true },
  Appearance: {
    label: 'settingsNav.tabAppearance',
    desktop: true,
    phone: true,
  },
  Notifications: {
    label: 'settingsNav.tabNotifications',
    desktop: true,
    phone: true,
  },
  Usage: { label: 'settingsNav.tabUsage', desktop: true, phone: true },
  Billing: { label: 'settingsNav.tabBilling', desktop: true, phone: true },
  Email: { label: 'settingsNav.tabEmail', desktop: true, phone: true },
  Calendar: { label: 'settingsNav.tabCalendar', desktop: true, phone: true },
  'API Keys': {
    label: 'settingsNav.tabApiKeys',
    desktop: true,
    phone: false,
    why: 'no API keys page on phones',
  },
  'Account Managers': {
    label: 'settingsNav.tabAccountManagers',
    desktop: true,
    phone: true,
  },
  Team: { label: 'settingsNav.tabTeamGeneral', desktop: true, phone: true },
  'Team Members': {
    label: 'settingsNav.tabTeamMembers',
    desktop: true,
    phone: true,
  },
  Teams: { label: 'settingsNav.tabTeamTeams', desktop: true, phone: true },
  Tags: { label: 'settingsNav.tabTags', desktop: true, phone: true },
  CRM: { label: 'settingsNav.tabCrm', desktop: true, phone: true },
  Connected: {
    label: 'settingsNav.tabIntegrations',
    desktop: true,
    phone: true,
  },
  Dock: {
    label: 'settingsNav.tabDock',
    desktop: true,
    phone: false,
    why: 'the dock is the desktop rail',
  },
  Shortcuts: {
    label: 'settingsNav.tabShortcuts',
    desktop: true,
    phone: false,
    why: 'no keyboard on touch devices',
  },
  Downloads: {
    label: 'settingsNav.tabDownloads',
    desktop: true,
    phone: false,
    why: 'desktop installers do not run on phones',
  },
  Agent: { label: 'settingsNav.tabMcpServer', desktop: true, phone: true },
  Harness: { label: 'settingsNav.tabRuntimes', desktop: true, phone: true },
  Agents: { label: 'settingsNav.tabAgents', desktop: true, phone: true },
  Routines: {
    label: 'settingsNav.tabRoutines',
    desktop: false,
    phone: true,
    why: 'on desktop Routines is in the Agents sidebar',
  },
  Artifacts: {
    label: 'settingsNav.tabArtifacts',
    desktop: false,
    phone: true,
    why: 'on desktop Artifacts is in the Agents sidebar',
  },
  Bots: { label: 'settingsNav.tabBots', desktop: true, phone: true },
};

const SETTINGS_TABS_NOT_IN_WEB: Record<string, string> = {
  'Native App': 'only an installed app has a version page',
  Mobile: 'native mobile apps only, in development builds',
  Admin: 'needs the admin-panel permission, which the demo user does not hold',
  Subscription: 'retired tab, kept as a slug for old links',
  Organization: 'retired tab, kept as a slug for old links',
  'AI Memory': 'retired tab, kept as a slug for old links',
  Inbox: 'retired tab, kept as a slug for old links',
  GitHub: 'retired tab, kept as a slug for old links',
};

/**
 * Routes the suite does not open as pages, each with its reason. Routes that
 * only make sense from a signed-out or new-hire start are driven by the
 * journeys (`journeys.ts`) and visited leniently here.
 */
const NOT_VISITED: Record<string, string> = {
  publicRoute: 'layout route without a path',
  authRoute: 'layout route without a path',
  appRoute: 'layout route without a path',
  loginPopupSuccessRoute:
    'closes its own window (`window.close()`), which ends the test page; the sign-in journey covers sign-in',
  emailSignupCallbackRoute:
    'the return address of a provider sign-up; it only works with the code a provider issues, and the sign-in journey covers the flow the demo offers',
  inboxLinkCallbackRoute:
    'the return address of an inbox link; it only works with the code a provider issues',
  demoSignInRoute:
    'the simulated provider consent page; it needs a pending inbox link (`link_id`) that `booking-flows.spec.ts` and the settings journeys create',
  meetRoute:
    'joins a call with camera and microphone; the demo has no media devices under automation',
  crmPipelineRetiredDatabaseRoute:
    'redirect for retired Databases links; needs a CRM database id the demo does not seed',
  crmRetiredDatabaseRoute:
    'redirect for retired Databases links; needs a CRM database id the demo does not seed',
  crmPipelineRecordFileItemRoute:
    'same view as crmRecordFileItemRoute, reached from a pipeline',
  crmPipelineRecordItemRoute:
    'same view as crmRecordItemRoute, reached from a pipeline',
  crmPipelineItemRoute: 'same view as crmItemRoute, reached from a pipeline',
};

type Binder = (
  world: WorldSnapshot,
  options: PlanOptions
) => Omit<PageTarget, 'routeName'>[] | { skip: string };

function rows(world: WorldSnapshot, table: string): Row[] {
  return (world.tables[table] ?? []).filter((row) => !row.deletedAt);
}

function entities(world: WorldSnapshot, ...types: string[]): EntitySummary[] {
  return world.entities.filter(
    (entity) => types.includes(entity.entityType) && !entity.deleted
  );
}

function page(
  route: string,
  kind: string,
  expectAny: string[] = [],
  extra: Partial<PageTarget> = {}
): Omit<PageTarget, 'routeName'> {
  return { route, kind, check: 'content', expectAny, ...extra };
}

function lenient(
  route: string,
  kind: string,
  note: string,
  extra: Partial<PageTarget> = {}
): Omit<PageTarget, 'routeName'> {
  return { route, kind, check: 'lenient', note, mayRedirect: true, ...extra };
}

const CALENDAR_PERIODS = ['month', 'week', 'day', '3days', 'agenda'];

function documents(world: WorldSnapshot): Row[] {
  return rows(world, 'documents');
}

function documentNames(row: Row): string[] {
  return names([row.displayName, row.name]);
}

function documentRoute(row: Row, base = '/drive'): string {
  return `${base}/${driveType(text(row.fileType) || null, text(row.documentSubType) || null)}/${row.id}`;
}

function channelNames(world: WorldSnapshot): Map<string, string[]> {
  const fromSoup = new Map(
    entities(world, 'CHANNEL').map((entity) => [entity.id, entity.name])
  );
  return new Map(
    rows(world, 'comms_channels').map((row) => [
      text(row.id),
      names([row.name, fromSoup.get(text(row.id))]),
    ])
  );
}

/**
 * What a call's page may be titled: its own name, or the name of the channel
 * it runs in while it is still going on.
 */
function callNames(world: WorldSnapshot, call: EntitySummary): string[] {
  const row = rows(world, 'comms_calls').find((item) => item.id === call.id);
  const channel = row ? channelNames(world).get(text(row.channelId)) : [];
  return names([call.name, ...(channel ?? [])]);
}

function mailSubjects(world: WorldSnapshot): Map<string, string[]> {
  const subjects = new Map<string, string[]>();
  for (const message of world.tables.email_messages ?? []) {
    const thread = text(message.threadId);
    const subject = text(message.subject).replace(/^(Re|AW|WG|Fwd?):\s*/i, '');
    if (subject)
      subjects.set(thread, names([...(subjects.get(thread) ?? []), subject]));
  }
  return subjects;
}

const BINDERS: Record<string, Binder> = {
  // --- Outside the app shell: signed-in visits are lenient -----------------
  baseRoute: () => [
    lenient('/', 'entry', 'the base path sends a signed-in user to Home'),
  ],
  loginRoute: () => [
    page('/login', 'auth', [], {
      start: 'signed-out',
      check: 'lenient',
      note: 'sign-in page; the journey signs in',
      mayRedirect: true,
    }),
  ],
  welcomeRoute: () => [
    page('/welcome', 'auth', [], {
      start: 'signed-out',
      check: 'lenient',
      note: 'welcome page; the journey signs in',
      mayRedirect: true,
    }),
  ],
  signupRoute: () => [
    page('/signup', 'auth', [], {
      start: 'signed-out',
      check: 'lenient',
      note: 'sign-up page',
      mayRedirect: true,
    }),
  ],
  onboardingRoute: () => [
    page('/onboarding', 'auth', [], {
      start: 'onboarding',
      check: 'lenient',
      note: 'onboarding; the journey completes it',
      mayRedirect: true,
    }),
  ],
  agentSignupRoute: () => [
    lenient('/signup/agent', 'auth', 'agent sign-up, for agent accounts', {
      start: 'signed-out',
    }),
  ],
  agentSetupRoute: () => [
    lenient('/agent-setup', 'auth', 'setup of an agent account'),
  ],
  agentSetupDoneRoute: () => [
    lenient('/agent-setup/done', 'auth', 'end of the agent setup'),
  ],
  accountManagerRoute: () => [
    lenient(
      '/account-manager/demo-grant',
      'auth',
      'account-manager grant link; the demo seeds no grant'
    ),
  ],
  githubConnectRoute: () => [
    lenient('/connect/github', 'auth', 'starts the GitHub link'),
  ],
  mobileEmailSignupRoute: () => [
    lenient('/mobile-email-signup', 'auth', 'native mobile sign-up step'),
  ],
  agentConnectRoute: () => [
    lenient('/connect/linear', 'auth', 'connector consent page'),
  ],
  inviteRoute: () => [
    lenient('/invite', 'auth', 'invite landing without a code'),
  ],
  internalInviteLinksRoute: () => [
    lenient('/internal/invite-links', 'auth', 'internal tool'),
  ],
  internalSystemStatusRoute: () => [
    lenient('/internal/status', 'auth', 'internal status page'),
  ],
  teamInviteRoute: () => [
    lenient('/team-invite', 'auth', 'team invite landing without a code'),
  ],
  channelInviteRoute: () => [
    lenient('/channel-invite', 'auth', 'channel invite landing without a code'),
  ],
  taskSlugRoute: (world) => {
    const team = (world.tables.teams ?? [])[0];
    const task = rows(world, 'tpd_tasks')[0];
    if (!team || !task) return { skip: 'no seeded task' };
    return [
      lenient(
        `/task-slug/${team.slug}-${task.number}`,
        'task',
        'short task link, resolves to the task'
      ),
    ];
  },
  publicBookingRoute: (world) => {
    const profile = (world.tables.sched_profiles ?? [])[0];
    if (!profile) return { skip: 'no booking profile seeded' };
    return [
      lenient(
        `/book/${profile.slug ?? profile.id}`,
        'booking',
        'public booking page of the seeded profile'
      ),
    ];
  },
  bookingReceiptRoute: (world) => {
    const booking = (world.tables.sched_bookings ?? [])[0];
    if (!booking) return { skip: 'no booking seeded' };
    return [
      lenient(
        `/booking/${booking.token ?? booking.id}`,
        'booking',
        'receipt of a seeded booking'
      ),
    ];
  },
  contractSigningRoute: () => [
    lenient(
      '/sign/demo-token',
      'contract',
      'signing link; the demo seeds no contract'
    ),
  ],
  formRespondRoute: (world) => {
    const form = world.entities.find(
      (entity) =>
        entity.fileType === 'form' || entity.typename === 'GraphqlSoupForm'
    );
    return [
      lenient(
        `/form/${form?.id ?? 'demo-form'}/respond`,
        'form',
        form ? 'public form page' : 'public form page; the demo seeds no form'
      ),
    ];
  },

  // --- Views without parameters -------------------------------------------
  homeSplitRoute: (world) => [
    page(
      '/home',
      'view',
      names(rows(world, 'email_messages').map((row) => row.subject))
        .concat(names(rows(world, 'tpd_tasks').map((row) => row.name)))
        .concat(names(documents(world).map((row) => row.name)))
    ),
  ],
  recentRoute: (world) => [
    page(
      '/recent',
      'view',
      names(documents(world).map((row) => row.name)).concat(
        names(rows(world, 'tpd_tasks').map((row) => row.name))
      ),
      { mayRedirect: true }
    ),
  ],
  forYouRoute: (world, options) => [
    options.viewport === 'phone'
      ? lenient(
          '/for-you',
          'view',
          'suggestions are a desktop feature (`useSuggestionsFlag`); a phone shows the page without them'
        )
      : page(
          '/for-you',
          'view',
          names((world.tables.ai_suggestions ?? []).map((row) => row.title)),
          { mayRedirect: true }
        ),
  ],
  activityRoute: () => [page('/activity', 'view')],
  passwordsRoute: () => [page('/passwords', 'view')],
  contractsRoute: () => [page('/contracts', 'view')],
  notificationsRoute: () => [page('/notifications', 'view')],
  agentsViewRoute: (world) => [
    page(
      '/agents',
      'view',
      names(rows(world, 'ai_agent_sessions').map((row) => row.name))
    ),
  ],
  agentsArchiveRoute: (world) => [
    page(
      '/agents/archive',
      'view',
      names(
        (world.tables.ai_agent_sessions ?? [])
          .filter((row) => row.archivedAt)
          .map((row) => row.name)
      )
    ),
  ],
  connectionsRoute: (world) => [
    page(
      '/connections',
      'view',
      names((world.tables.ai_connectors ?? []).map((row) => row.name))
    ),
  ],
  routinesRoute: (world) => [
    page(
      '/routines',
      'view',
      names(rows(world, 'ai_routines').map((row) => row.name))
    ),
  ],
  routineCreateRoute: () => [page('/routines/new', 'view')],
  emailSplitRoute: (world) => [
    page('/mail', 'view', [...mailSubjects(world).values()].flat()),
  ],
  emailComposeRoute: () => [page('/mail/new', 'view')],
  tasksSplitRoute: (world) => [
    page(
      '/tasks',
      'view',
      names(rows(world, 'tpd_tasks').map((row) => row.name))
    ),
  ],
  tasksProjectsRoute: (world) => [
    page(
      '/tasks/projects',
      'view',
      names(rows(world, 'tpd_initiatives').map((row) => row.name))
    ),
  ],
  reviewsSplitRoute: () => [page('/reviews', 'view')],
  bookingLinksRoute: (world) => [
    page(
      '/scheduling',
      'view',
      names(
        (world.tables.sched_profiles ?? []).flatMap((row) => [
          row.name,
          // A phone lists the event types without their profile's name.
          ...text(row.eventTypesTitles).split('\n'),
        ])
      )
    ),
  ],
  externalRoute: (world) => [
    page(
      '/external',
      'view',
      names(rows(world, 'comms_external_chats').map((row) => row.name))
    ),
  ],
  calendarSearchRoute: () => [
    page('/calendar/search', 'view', [], {
      // Without a query the calendar opens instead of an empty search.
      mayRedirect: true,
    }),
  ],
  calendarSettingsRoute: (world, options) => [
    page(
      '/calendar/settings',
      'view',
      names([
        ...(world.tables.cal_calendars ?? []).map((row) => row.name),
        // A phone lists the accounts on this page and keeps the calendars one
        // tap deeper, under Busy calendars; there the account address shows at once.
        ...(options.viewport === 'phone'
          ? (world.tables.cal_calendars ?? []).map((row) => row.emailAddress)
          : []),
      ])
    ),
  ],
  channelsSplitRoute: (world) => [
    page('/channels', 'view', [...channelNames(world).values()].flat()),
  ],
  callsRoute: (world) => [
    page(
      '/calls',
      'view',
      names(entities(world, 'CALL').map((entity) => entity.name))
    ),
  ],
  companiesRoute: (world) => [
    page(
      '/companies',
      'view',
      names(entities(world, 'CRM_COMPANY').map((row) => row.name))
    ),
  ],
  foldersRoute: (world) => [
    page(
      '/folders',
      'view',
      names(rows(world, 'drive_folders').map((row) => row.name)),
      { mayRedirect: true }
    ),
  ],
  searchRoute: () => [page('/search', 'view')],
  driveSplitRoute: (world) => [
    page(
      '/drive',
      'view',
      names(documents(world).map((row) => row.name)).concat(
        names(rows(world, 'drive_folders').map((row) => row.name))
      )
    ),
  ],
  bookingSimulatorRoute: () => [
    page('/booking-simulator', 'view', [
      'Buchungsseiten-Simulator',
      'Booking page simulator',
    ]),
  ],

  // --- Parameters with a fixed set of values --------------------------------
  driveTabRoute: (world) =>
    // The tabs this build's route accepts (older releases have two of four).
    routeParamValues('driveTabRoute', 'tab').map((tab) =>
      page(
        `/drive/${tab}`,
        'drive-tab',
        tab === 'trash'
          ? names(
              (world.tables.documents ?? [])
                .filter((row) => row.deletedAt)
                .map((row) => row.name)
            )
          : names(documents(world).map((row) => row.name))
      )
    ),
  calendarSplitRoute: (world) =>
    CALENDAR_PERIODS.map((period) =>
      page(
        `/calendar/${period}`,
        'calendar',
        names((world.tables.cal_events ?? []).map((row) => row.title))
      )
    ),
  homeCalendarRoute: () =>
    CALENDAR_PERIODS.slice(0, 2).map((period) =>
      page(`/home/calendar/${period}`, 'calendar', [], { mayRedirect: true })
    ),
  notificationsCalendarRoute: () =>
    CALENDAR_PERIODS.slice(0, 2).map((period) =>
      page(`/notifications/calendar/${period}`, 'calendar', [], {
        mayRedirect: true,
      })
    ),
  tasksTimeRoute: () =>
    ['week', 'team'].map((view) => page(`/tasks/time/${view}`, 'time')),
  settingsRoute: (_world, options) => {
    // A phone shows Settings as a sheet over the app, opens it from a URL
    // only when the app starts on that URL, and drops the URL once it has.
    const phone = options.viewport === 'phone';
    const sheet = phone ? { mayRedirect: true, fresh: true } : {};
    const pages: Omit<PageTarget, 'routeName'>[] = [
      page(
        '/settings',
        'settings',
        [message(options.locale, 'settingsNav.tabAccount')],
        { ...sheet, mayRedirect: true }
      ),
    ];
    for (const [tab, slug] of settingsSlugs()) {
      const known = SETTINGS_TABS[tab];
      const available = known?.[options.viewport] ?? false;
      if (known && available) {
        pages.push(
          page(
            `/settings/${slug}`,
            'settings',
            [message(options.locale, known.label)],
            sheet
          )
        );
      } else {
        pages.push(
          lenient(
            `/settings/${slug}`,
            'settings',
            `tab not offered here: ${known?.why ?? SETTINGS_TABS_NOT_IN_WEB[tab] ?? 'not in the settings nav'}`,
            {
              ...sheet,
              // The sheet says so for a tab it does not have.
              mayShow: [
                message(options.locale, 'settingsNav.sectionUnavailable'),
              ],
            }
          )
        );
      }
    }
    return pages;
  },
  brandingStudioRoute: () => [
    page('/branding-studio', 'studio'),
    ...studioSections().map((section) =>
      page(`/branding-studio/${section}`, 'studio')
    ),
  ],

  // --- Detail pages of seeded entities --------------------------------------
  driveFolderRoute: (world) => [
    page(
      '/drive/folder',
      'folder',
      names(rows(world, 'drive_folders').map((row) => row.name))
    ),
    ...rows(world, 'drive_folders').map((row) =>
      page(`/drive/folder/${row.id}`, 'folder', names([row.name]))
    ),
  ],
  driveRootDocumentRoute: (world) =>
    documents(world).map((row) =>
      page(
        documentRoute(row),
        `document:${driveType(text(row.fileType) || null, text(row.documentSubType) || null)}`,
        documentNames(row)
      )
    ),
  driveFolderDocumentRoute: (world) => {
    const inFolders = documents(world).filter((row) => row.projectId);
    const perFolder = new Map<string, Row>();
    for (const row of inFolders)
      if (!perFolder.has(text(row.projectId)))
        perFolder.set(text(row.projectId), row);
    return [...perFolder.values()]
      .slice(0, 6)
      .map((row) =>
        page(
          documentRoute(row, `/drive/folder/${row.projectId}`),
          'folder-document',
          documentNames(row)
        )
      );
  },
  driveTabDocumentRoute: (world) => {
    const perType = new Map<string, Row>();
    for (const row of documents(world)) {
      const type = driveType(
        text(row.fileType) || null,
        text(row.documentSubType) || null
      );
      if (!perType.has(type)) perType.set(type, row);
    }
    return [...perType.values()].map((row) =>
      page(
        documentRoute(row, '/drive/recent'),
        'tab-document',
        documentNames(row)
      )
    );
  },
  driveCallRoute: (world) => {
    const calls = entities(world, 'CALL');
    if (!calls.length) return { skip: 'no call seeded' };
    return calls
      .slice(0, 2)
      .map((call) =>
        page(`/drive/call/${call.id}`, 'call', callNames(world, call))
      );
  },
  homeDocumentRoute: (world) =>
    documents(world)
      .filter((row) => row.fileType === 'md' && !row.documentSubType)
      .slice(0, 2)
      .map((row) =>
        page(documentRoute(row, '/home'), 'home-preview', documentNames(row))
      ),
  homeChannelRoute: (world) =>
    rows(world, 'comms_channels')
      .filter((row) => row.name)
      .slice(0, 2)
      .map((row) =>
        page(`/home/channel/${row.id}`, 'home-preview', names([row.name]))
      ),
  homePreviewRoute: (world) => {
    const thread = rows(world, 'email_threads')[0];
    const subjects = mailSubjects(world);
    return thread
      ? [
          page(
            `/home/email/${thread.id}`,
            'home-preview',
            subjects.get(text(thread.id)) ?? []
          ),
        ]
      : { skip: 'no mail thread seeded' };
  },
  routineDetailRoute: (world) =>
    rows(world, 'ai_routines').map((row) =>
      page(`/routines/${row.id}`, 'routine', names([row.name]))
    ),
  agentsRoute: (world) =>
    rows(world, 'ai_agent_sessions').map((row) =>
      row.archivedAt
        ? lenient(
            `/agents/${row.id}`,
            'agent-session',
            'an archived session: the Agents view opens a new conversation instead'
          )
        : page(`/agents/${row.id}`, 'agent-session', names([row.name]))
    ),
  codersRoute: (world) => {
    const session = rows(world, 'ai_agent_sessions')[0];
    if (!session) return { skip: 'no agent session seeded' };
    return [
      lenient(
        `/coders/${session.id}`,
        'agent-session',
        'coding-agent pane; the demo seeds no coding session, so an ordinary one opens'
      ),
    ];
  },
  agentChatsRoute: (world) => {
    const chats = entities(world, 'CHAT');
    if (!chats.length)
      return { skip: 'no legacy AI chat seeded (agent sessions replace them)' };
    return chats.map((chat) =>
      page(`/agents/chat/${chat.id}`, 'chat', names([chat.name]))
    );
  },
  agentDashboardRoute: (world) => {
    const bots = (world.tables.users ?? []).filter((row) => row.isAgent);
    if (!bots.length) return { skip: 'no agent account seeded' };
    return bots.map((bot) =>
      lenient(
        `/agent-accounts/${encodeURIComponent(text(bot.id))}`,
        'agent-account',
        'agent profile and dashboard'
      )
    );
  },
  dashboardRoute: () => ({
    skip: 'no dashboard seeded: dashboards are built by agent accounts at run time',
  }),
  agentScreenRoute: (world) =>
    (world.tables.ai_harnesses ?? []).map((row) =>
      lenient(
        `/screen/${row.id}`,
        'agent-screen',
        'remote screen of a machine; nothing streams in the demo'
      )
    ),
  emailThreadRoute: (world) => {
    const subjects = mailSubjects(world);
    return rows(world, 'email_threads').map((row) =>
      page(`/mail/${row.id}`, 'mail', subjects.get(text(row.id)) ?? [])
    );
  },
  taskDetailRoute: (world) =>
    rows(world, 'tpd_tasks').map((row) =>
      page(`/tasks/${row.id}`, 'task', names([row.name]))
    ),
  projectDetailRoute: (world) =>
    rows(world, 'tpd_initiatives').flatMap((row) =>
      ['overview', 'tasks', 'time'].map((section) =>
        page(
          `/tasks/projects/${row.id}/${section}`,
          'project',
          names([row.name])
        )
      )
    ),
  projectTaskRoute: (world) => {
    const project = rows(world, 'tpd_initiatives')[0];
    const task = rows(world, 'tpd_tasks')[0];
    if (!project || !task) return { skip: 'no project or task seeded' };
    return [
      page(
        `/tasks/projects/${project.id}/tasks/task/${task.id}`,
        'task',
        names([task.name])
      ),
    ];
  },
  tasksTimeTaskRoute: (world) => {
    const task = rows(world, 'tpd_tasks')[0];
    if (!task) return { skip: 'no task seeded' };
    return [
      page(`/tasks/time/week/task/${task.id}`, 'task', names([task.name])),
    ];
  },
  reviewsPrRoute: (world) => {
    const prs = world.entities.filter(
      (entity) =>
        /PULL_REQUEST|FOREIGN/.test(entity.entityType) && !entity.deleted
    );
    if (!prs.length) return { skip: 'no pull request seeded' };
    return prs
      .slice(0, 5)
      .map((pr) =>
        page(`/reviews/pr/${pr.id}`, 'pull-request', names([pr.name]))
      );
  },
  prDetailRoute: (world) => {
    const prs = world.entities.filter(
      (entity) =>
        /PULL_REQUEST|FOREIGN/.test(entity.entityType) && !entity.deleted
    );
    if (!prs.length) return { skip: 'no pull request seeded' };
    return prs.slice(0, 2).map((pr) =>
      // The short link ends on the pull request's page in Reviews.
      page(`/pr/${pr.id}`, 'pull-request', names([pr.name]), {
        mayRedirect: true,
      })
    );
  },
  externalChatRoute: (world) => {
    const chats = rows(world, 'comms_external_chats');
    if (!chats.length) return { skip: 'no external chat seeded' };
    return chats.map((row) =>
      page(`/external/chat/${row.id}`, 'external-chat', names([row.name]))
    );
  },
  channelDetailRoute: (world) => {
    const channels = channelNames(world);
    return rows(world, 'comms_channels').map((row) => {
      const id = text(row.id);
      const joined = text(row.participantsUserIds)
        .split('\n')
        .includes(world.userId);
      // The release names a channel from the viewer's own channels. One the
      // viewer has not joined is titled “New Channel” when it is opened by
      // its address, so its messages are what shows it is the right one.
      const messages = joined
        ? []
        : rows(world, 'comms_messages')
            .filter((message) => message.parentId === id)
            .map((message) => message.content);
      return page(
        `/channels/${id}`,
        'channel',
        names([...(channels.get(id) ?? []), ...messages])
      );
    });
  },
  callsCallRoute: (world) => {
    const calls = entities(world, 'CALL');
    if (!calls.length) return { skip: 'no call seeded' };
    return calls.map((call) =>
      page(`/calls/call/${call.id}`, 'call', callNames(world, call))
    );
  },
  callDetailRoute: (world) => {
    const calls = entities(world, 'CALL');
    if (!calls.length) return { skip: 'no call seeded' };
    return calls.slice(0, 3).map((call) =>
      // The short link ends on the call's page in the Calls view.
      page(`/call/${call.id}`, 'call', callNames(world, call), {
        mayRedirect: true,
      })
    );
  },
  crmRecordRoute: (world) => [
    ...entities(world, 'CRM_COMPANY').map((row) =>
      page(`/companies/company/${row.id}`, 'company', names([row.name]))
    ),
    ...entities(world, 'CRM_CONTACT').map((row) =>
      page(`/companies/contact/${row.id}`, 'contact', names([row.name]))
    ),
    ...entities(world, 'CRM_COMPANY')
      .slice(0, 1)
      .flatMap((row) =>
        ['team', 'emails', 'files', 'tasks', 'calls'].map((section) =>
          page(
            `/companies/company/${row.id}/${section}`,
            'company-section',
            names([row.name])
          )
        )
      ),
    ...entities(world, 'CRM_CONTACT')
      .slice(0, 1)
      .flatMap((row) =>
        ['emails', 'files', 'tasks', 'calls'].map((section) =>
          page(
            `/companies/contact/${row.id}/${section}`,
            'contact-section',
            names([row.name])
          )
        )
      ),
  ],
  crmPipelineRoute: (world) => {
    const pipelines = rows(world, 'crm_pipelines');
    if (!pipelines.length) return { skip: 'no pipeline seeded' };
    return pipelines.map((row) =>
      page(`/companies/pipeline/${row.id}`, 'pipeline', names([row.name]))
    );
  },
  crmPipelineRecordRoute: (world) => {
    const pipeline = rows(world, 'crm_pipelines')[0];
    const company = entities(world, 'CRM_COMPANY')[0];
    if (!pipeline || !company) return { skip: 'no pipeline seeded' };
    return [
      page(
        `/companies/pipeline/${pipeline.id}/company/${company.id}`,
        'company',
        names([company.name])
      ),
    ];
  },
  crmItemRoute: (world) => {
    const thread = rows(world, 'email_threads')[0];
    if (!thread) return { skip: 'no mail thread seeded' };
    return [
      lenient(
        `/companies/email/${thread.id}`,
        'crm-item',
        'a mail thread opened from the Customers activity list'
      ),
    ];
  },
  crmRecordItemRoute: (world) => {
    const company = entities(world, 'CRM_COMPANY')[0];
    const thread = rows(world, 'email_threads')[0];
    if (!company || !thread)
      return { skip: 'no company or mail thread seeded' };
    return [
      lenient(
        `/companies/company/${company.id}/emails/${thread.id}`,
        'crm-item',
        "a mail thread opened from a company's Emails section"
      ),
    ];
  },
  crmRecordFileItemRoute: (world) => {
    const company = entities(world, 'CRM_COMPANY')[0];
    const document = documents(world).find(
      (row) => row.fileType === 'md' && !row.documentSubType
    );
    if (!company || !document) return { skip: 'no company or document seeded' };
    return [
      lenient(
        `/companies/company/${company.id}/files/document/${document.id}/md`,
        'crm-item',
        "a document opened from a company's Files section"
      ),
    ];
  },
  crmRetiredRecordDatabasesRoute: (world) => {
    const company = entities(world, 'CRM_COMPANY')[0];
    if (!company) return { skip: 'no company seeded' };
    return [
      lenient(
        `/companies/company/${company.id}/databases`,
        'company',
        'retired Databases section: redirects to the record'
      ),
    ];
  },
  crmPipelineRetiredRecordDatabasesRoute: () => ({
    skip: 'same redirect as crmRetiredRecordDatabasesRoute, reached from a pipeline',
  }),
  legacyContentRoute: (world) => {
    const pages: Omit<PageTarget, 'routeName'>[] = [];
    const add = (type: string, id: unknown, name: unknown) => {
      if (id)
        pages.push(
          page(`/${type}/${id}`, 'legacy-link', names([name]), {
            mayRedirect: true,
          })
        );
    };
    const document = documents(world).find(
      (row) => row.fileType === 'md' && !row.documentSubType
    );
    add('md', document?.id, document?.name);
    const task = rows(world, 'tpd_tasks')[0];
    add('task', task?.id, task?.name);
    const channel = rows(world, 'comms_channels').find((row) => row.name);
    add('channel', channel?.id, channel?.name);
    const project = rows(world, 'tpd_initiatives')[0];
    add('initiative', project?.id, project?.name);
    const company = entities(world, 'CRM_COMPANY')[0];
    add('company', company?.id, company?.name);
    const contact = entities(world, 'CRM_CONTACT')[0];
    add('contact', contact?.id, contact?.name);
    const routine = rows(world, 'ai_routines')[0];
    add('routine', routine?.id, routine?.name);
    const database = world.entities.find(
      (entity) =>
        entity.fileType === 'database' || /DATABASE$/.test(entity.entityType)
    );
    add('database', database?.id, database?.name);
    return pages;
  },
  notFoundRoute: () => [
    lenient(
      '/this-page-does-not-exist',
      'not-found',
      'an unknown path: the split router falls back to the default pane (Home)'
    ),
  ],
};

/** Debug views every build registers (`debugRoute:<id>`). */
function debugBinder(name: string): Binder | undefined {
  const id = /^debugRoute:(.+)$/.exec(name)?.[1];
  if (!id) return undefined;
  return () => [
    lenient(`/debug/${id}`, 'debug', 'component gallery for developers', {
      mayRedirect: false,
      anyLanguage:
        'a developer gallery of components with English specimen text; no visitor navigation leads to it',
    }),
  ];
}

/** Calendar events open in the calendar, focused by a search parameter. */
function eventPages(world: WorldSnapshot): PageTarget[] {
  return (world.tables.cal_events ?? []).map((row) => ({
    route: `/calendar/week?s0.calendar.eventId=${row.id}`,
    routeName: 'calendarSplitRoute',
    kind: 'event',
    check: 'content' as const,
    expectAny: names([row.title]),
  }));
}

/** Databases open as Drive details; they are Soup entities, not documents. */
function databasePages(world: WorldSnapshot): PageTarget[] {
  return world.entities
    .filter(
      (entity) =>
        !entity.deleted &&
        (entity.fileType === 'database' || /DATABASE$/.test(entity.entityType))
    )
    .map((entity) => ({
      route: `/drive/database/${entity.id}`,
      routeName: 'driveRootDocumentRoute',
      kind: 'database',
      check: 'content' as const,
      expectAny: names([entity.name]),
    }));
}

/** Kinds where every page is its own screen; the others are detail pages of one view. */
export const EVERY_PAGE_KINDS = new Set([
  'view',
  'settings',
  'studio',
  'drive-tab',
  'calendar',
  'time',
  'auth',
  'entry',
  'debug',
  'not-found',
  'booking',
  'form',
  'contract',
  'legacy-link',
]);

function limitPerKind(
  targets: PageTarget[],
  max: number | undefined
): PageTarget[] {
  if (!max) return targets;
  const counts = new Map<string, number>();
  return targets.filter((target) => {
    if (EVERY_PAGE_KINDS.has(target.kind)) return true;
    const count = (counts.get(target.kind) ?? 0) + 1;
    counts.set(target.kind, count);
    return count <= max;
  });
}

/** The pages to visit for a route table and a world. */
export function planPages(
  table: RouteDefinition[],
  world: WorldSnapshot,
  options: PlanOptions
): Plan {
  const targets: PageTarget[] = [];
  const skipped: SkippedRoute[] = [];
  const unbound: string[] = [];

  for (const route of table) {
    const reason = NOT_VISITED[route.name];
    if (reason) {
      skipped.push({ routeName: route.name, template: route.template, reason });
      continue;
    }
    const binder = BINDERS[route.name] ?? debugBinder(route.name);
    if (!binder) {
      unbound.push(`${route.name} (${route.template})`);
      continue;
    }
    const bound = binder(world, options);
    if ('skip' in bound) {
      skipped.push({
        routeName: route.name,
        template: route.template,
        reason: bound.skip,
      });
      continue;
    }
    targets.push(
      ...bound.map((target) => ({ ...target, routeName: route.name }))
    );
  }
  targets.push(...eventPages(world), ...databasePages(world));

  const seen = new Set<string>();
  const unique = targets.filter((target) => {
    if (seen.has(target.route)) return false;
    seen.add(target.route);
    return true;
  });
  return {
    targets: limitPerKind(unique, options.maxPerKind),
    skipped,
    unbound,
  };
}

/** Reads the world from a loaded demo page (run inside `page.evaluate`). */
export function readWorldInPage(): WorldSnapshot {
  type DemoWindow = {
    __MACRO_DEMO__: {
      store: {
        world: {
          tables: Record<string, Record<string, Record<string, unknown>>>;
          kv: Record<string, unknown>;
          session: { userId?: string };
        };
      };
      entities?: () => WorldSnapshot['entities'];
    };
  };
  const demo = (window as unknown as DemoWindow).__MACRO_DEMO__;
  const world = demo.store.world;
  const tables: WorldSnapshot['tables'] = {};
  for (const [name, table] of Object.entries(world.tables)) {
    tables[name] = Object.values(table).map((row) => {
      const slim: Record<string, string | number | boolean | null> = {};
      for (const [key, value] of Object.entries(row)) {
        if (
          value === null ||
          typeof value === 'number' ||
          typeof value === 'boolean'
        )
          slim[key] = value;
        else if (typeof value === 'string')
          slim[key] = value.length > 160 ? value.slice(0, 160) : value;
        else if (Array.isArray(value)) {
          // What a row's parts are called (the event types of a booking
          // profile), one per line.
          const titles = value.flatMap((part) =>
            part && typeof (part as { title?: unknown }).title === 'string'
              ? [(part as { title: string }).title]
              : []
          );
          if (titles.length) slim[`${key}Titles`] = titles.join('\n');
          // Who a row's people are (a channel's participants).
          const people = value.flatMap((part) =>
            part && typeof (part as { userId?: unknown }).userId === 'string'
              ? [(part as { userId: string }).userId]
              : []
          );
          if (people.length) slim[`${key}UserIds`] = people.join('\n');
        }
      }
      return slim;
    });
  }
  return {
    tables,
    kv: {},
    entities: demo.entities?.() ?? [],
    userId: world.session.userId ?? '',
  };
}

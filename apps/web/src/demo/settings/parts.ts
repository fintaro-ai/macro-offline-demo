/**
 * What a demo shows: every part of the app (and of the demo layer) a
 * presenter can switch off, and how each one is applied. Pure data, so the
 * feature flags (`../flags.ts`), the boot parameters and the tests can read
 * it before any app module runs.
 *
 * Every part defaults to what the original app does: an untouched demo is the
 * original app. Most parts are shown by default; an opt-in part
 * (`shownByDefault: false`) adds something the original lacks and starts
 * off. The stored choice lists the parts switched away from their default,
 * so an opt-in part in that list is on (`partShownIn`). `apply` lists the
 * app's own switches a hidden part turns (nav items, routes, create-menu
 * entries, settings tabs, promotion cards, feature flags) and the demo's
 * (WebMCP tools, the live agent's chapters and commands). A part with
 * `direct` is also read by a condition in app code through `demoShows(id)`
 * (`./access.ts`); the README's App patches table lists each one.
 */
import type { TranslationKey } from '@app/lib/i18n';

/** The nav ids of the `drive-types` part (`../drive-types.ts`). */
export const DRIVE_TYPE_NAV_IDS = [
  'drive-databases',
  'drive-forms',
  'drive-canvases',
  'drive-spreadsheets',
] as const;

export type DemoPartGroup =
  | 'start'
  | 'navigation'
  | 'ai'
  | 'integrations'
  | 'demo';

export const DEMO_PART_GROUPS: readonly DemoPartGroup[] = [
  'start',
  'navigation',
  'ai',
  'integrations',
  'demo',
];

/** Each group's heading, in Tailor the demo and the overview's Modules. */
export const DEMO_PART_GROUP_LABELS = {
  start: 'demoSettings.groupStart',
  navigation: 'demoSettings.groupNavigation',
  ai: 'demoSettings.groupAi',
  integrations: 'demoSettings.groupIntegrations',
  demo: 'demoSettings.groupDemo',
} as const satisfies Record<DemoPartGroup, TranslationKey>;

export type DemoPartApply = {
  /** Ids of the rail, the More list, the phone dock and the "go to" commands. */
  nav?: readonly string[];
  /** First path segments: a hidden part's routes show the start page. */
  routes?: readonly string[];
  /** Create-menu entries (`blockName`), with their commands and hotkeys. */
  creatables?: readonly string[];
  /** Tabs of the app's Settings. */
  settingsTabs?: readonly string[];
  /**
   * Settings tabs that stay while this part is hidden, even when another
   * hidden part lists them: the SyncLogin preset hides the Agents module but
   * keeps Machines and the MCP server, which belong to SyncLogin.
   */
  keepsSettingsTabs?: readonly string[];
  /** Promotion card ids; a trailing `*` matches a prefix. */
  promotions?: readonly string[];
  /** Feature flags forced off (`../flags.ts`): read once, so a reload applies them. */
  flags?: readonly string[];
  /** WebMCP read tools that only make sense with the part. */
  webmcpTools?: readonly string[];
  /** Live agent chapters that need the part. */
  chapters?: readonly string[];
  /** Live agent commands that need the part. */
  commands?: readonly string[];
  /** A condition in app or demo code reads `demoShows(id)`. */
  direct?: true;
  /** Decided once per page (`bootShows`), so switching it reloads. */
  reload?: true;
};

export type DemoPart = {
  id: string;
  group: DemoPartGroup;
  labelKey: TranslationKey;
  descriptionKey: TranslationKey;
  /**
   * What the original app does. False for an opt-in part, which adds what
   * the original lacks; the stored list then names it when it is on.
   */
  shownByDefault: boolean;
  /** Only meaningful with the demo's tools (`?demo-tools`). */
  toolsOnly?: true;
  apply: DemoPartApply;
};

type PartInput = Omit<DemoPart, 'shownByDefault'> & {
  shownByDefault?: false;
};

const part = (input: PartInput): DemoPart => ({
  ...input,
  shownByDefault: input.shownByDefault ?? true,
});

export const DEMO_PARTS: readonly DemoPart[] = [
  // Start page ---------------------------------------------------------------
  /* @__PURE__ */ part({
    id: 'connect-tools',
    group: 'start',
    labelKey: 'demoSettings.connectTools',
    descriptionKey: 'demoSettings.connectToolsHint',
    apply: { promotions: ['home-setup'] },
  }),
  /* @__PURE__ */ part({
    id: 'invite-team',
    group: 'start',
    labelKey: 'demoSettings.inviteTeam',
    descriptionKey: 'demoSettings.inviteTeamHint',
    apply: { direct: true },
  }),
  // "Macro videos": every bundled tutorial video and each of its entry points
  // (list rows, empty-state pills, sidebar items, the dialog and its shelf),
  // all through `availableTutorial` in `video-tutorials/views/BlockTutorial.tsx`.
  // The id stays `tutorial-videos` so presets and shared links keep working.
  /* @__PURE__ */ part({
    id: 'tutorial-videos',
    group: 'start',
    labelKey: 'demoSettings.tutorialVideos',
    descriptionKey: 'demoSettings.tutorialVideosHint',
    apply: { direct: true },
  }),
  /* @__PURE__ */ part({
    id: 'view-tours',
    group: 'start',
    labelKey: 'demoSettings.viewTours',
    descriptionKey: 'demoSettings.viewToursHint',
    apply: { direct: true },
  }),
  /* @__PURE__ */ part({
    id: 'setup-prompts',
    group: 'start',
    labelKey: 'demoSettings.setupPrompts',
    descriptionKey: 'demoSettings.setupPromptsHint',
    apply: {
      promotions: [
        'calendar-accounts*',
        'pull-request-repositories',
        'routine-suggestions:*',
      ],
    },
  }),
  /* @__PURE__ */ part({
    id: 'download-app',
    group: 'start',
    labelKey: 'demoSettings.downloadApp',
    descriptionKey: 'demoSettings.downloadAppHint',
    apply: { settingsTabs: ['Downloads', 'Native App'] },
  }),
  /* @__PURE__ */ part({
    id: 'billing',
    group: 'start',
    labelKey: 'demoSettings.billing',
    descriptionKey: 'demoSettings.billingHint',
    apply: { settingsTabs: ['Billing', 'Usage'], direct: true },
  }),

  /* @__PURE__ */ part({
    // The SyncLogin preset (`presets.ts`): leaves the settings SyncLogin
    // keeps, Account, SyncLogin, Approvals, Integrations, Machines, MCP and
    // API keys, and hides the pages that are Macro's alone.
    id: 'macro-settings',
    group: 'start',
    labelKey: 'demoSettings.macroSettings',
    descriptionKey: 'demoSettings.macroSettingsHint',
    apply: {
      settingsTabs: [
        'Team',
        'Team Members',
        'Teams',
        'Email',
        'Calendar',
        'Agents',
        'Routines',
        'Artifacts',
        'CRM',
        'Appearance',
        'Dock',
        'Notifications',
        'Shortcuts',
        'Tags',
        'Account Managers',
        'Bots',
        'Admin',
      ],
      keepsSettingsTabs: ['Harness', 'Agent'],
    },
  }),

  // Navigation ---------------------------------------------------------------
  /* @__PURE__ */ part({
    id: 'mail',
    group: 'navigation',
    labelKey: 'demoSettings.mail',
    descriptionKey: 'demoSettings.mailHint',
    apply: {
      nav: ['mail'],
      routes: ['mail'],
      creatables: ['email'],
      settingsTabs: ['Email'],
      webmcpTools: ['list_mail_threads', 'get_mail_thread'],
      chapters: ['e-mail', 'fintaro-angebot', 'fintaro-postfach'],
      commands: ['reply-to-mail'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'calendar',
    group: 'navigation',
    labelKey: 'demoSettings.calendar',
    descriptionKey: 'demoSettings.calendarHint',
    apply: {
      nav: ['calendar'],
      routes: ['calendar'],
      settingsTabs: ['Calendar'],
      webmcpTools: ['list_calendar_events'],
      chapters: ['kalender', 'fintaro-termin'],
      commands: ['create-event'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'tasks',
    group: 'navigation',
    labelKey: 'demoSettings.tasks',
    descriptionKey: 'demoSettings.tasksHint',
    apply: {
      nav: ['tasks'],
      routes: ['tasks', 'task', 'projects', 'time'],
      creatables: ['task', 'project', 'initiative'],
      webmcpTools: ['list_tasks', 'get_task'],
      chapters: ['home-und-aufgabe', 'projekte-und-board'],
      commands: ['create-task'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'drive',
    group: 'navigation',
    labelKey: 'demoSettings.drive',
    descriptionKey: 'demoSettings.driveHint',
    apply: {
      nav: ['documents', ...DRIVE_TYPE_NAV_IDS],
      routes: ['documents', 'drive', 'folders', 'folder'],
      creatables: [
        'md',
        'spreadsheet',
        'psd',
        'fig',
        'ai',
        'canvas',
        'snippet',
        'form',
        'code',
      ],
      webmcpTools: ['list_documents', 'get_document'],
      chapters: ['dokumente', 'team-und-freigaben', 'ki-assistent'],
      commands: ['open-document', 'share-document', 'ask-ai'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'databases',
    group: 'navigation',
    labelKey: 'demoSettings.databases',
    descriptionKey: 'demoSettings.databasesHint',
    apply: {
      nav: ['drive-databases'],
      routes: ['database'],
      creatables: ['database'],
      chapters: ['datenbanken'],
      commands: ['add-database-row'],
    },
  }),
  /* @__PURE__ */ part({
    // Opt-in: the original has no such entries. Each opens Drive filtered
    // to its type (`../drive-types.ts`); Drive and Databases still gate them.
    id: 'drive-types',
    group: 'navigation',
    labelKey: 'demoSettings.driveTypes',
    descriptionKey: 'demoSettings.driveTypesHint',
    shownByDefault: false,
    apply: { nav: DRIVE_TYPE_NAV_IDS },
  }),
  /* @__PURE__ */ part({
    id: 'channels',
    group: 'navigation',
    labelKey: 'demoSettings.channels',
    descriptionKey: 'demoSettings.channelsHint',
    apply: {
      nav: ['channels'],
      routes: ['channels', 'channel'],
      creatables: ['channel'],
      webmcpTools: ['list_channels', 'list_channel_messages'],
      chapters: ['kanaele', 'team-und-freigaben'],
      commands: ['post-in-channel', 'share-document'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'crm',
    group: 'navigation',
    labelKey: 'demoSettings.crm',
    descriptionKey: 'demoSettings.crmHint',
    apply: {
      nav: ['companies'],
      routes: ['companies', 'pipeline'],
      settingsTabs: ['CRM'],
      webmcpTools: ['list_crm_companies', 'get_crm_company'],
      chapters: ['crm'],
      commands: ['move-deal'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'agents',
    group: 'navigation',
    labelKey: 'demoSettings.agents',
    descriptionKey: 'demoSettings.agentsHint',
    apply: {
      nav: ['agents'],
      routes: [
        'agents',
        'agent-accounts',
        'dashboard',
        'coders',
        'connections',
        'screen',
      ],
      creatables: ['agent', 'skill'],
      settingsTabs: ['Agent', 'Agents', 'Harness', 'Bots', 'Artifacts'],
      chapters: ['agenten', 'agent-bildschirm'],
      commands: ['start-agent-request'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'routines',
    group: 'navigation',
    labelKey: 'demoSettings.routines',
    descriptionKey: 'demoSettings.routinesHint',
    apply: {
      nav: ['routines'],
      routes: ['routines'],
      creatables: ['routine'],
      settingsTabs: ['Routines'],
      promotions: ['routine-suggestions:*'],
      chapters: ['routinen'],
      commands: ['create-routine'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'notifications',
    group: 'navigation',
    labelKey: 'demoSettings.notifications',
    descriptionKey: 'demoSettings.notificationsHint',
    apply: {
      nav: ['notifications'],
      routes: ['notifications'],
      chapters: ['benachrichtigungen'],
      commands: ['show-notifications'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'scheduling',
    group: 'navigation',
    labelKey: 'demoSettings.scheduling',
    descriptionKey: 'demoSettings.schedulingHint',
    apply: {
      nav: ['booking-links'],
      routes: ['scheduling'],
      chapters: ['fintaro-termin'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'calls',
    group: 'navigation',
    labelKey: 'demoSettings.calls',
    descriptionKey: 'demoSettings.callsHint',
    apply: { nav: ['calls'], routes: ['calls', 'call'], creatables: ['call'] },
  }),
  /* @__PURE__ */ part({
    id: 'for-you',
    group: 'navigation',
    labelKey: 'demoSettings.forYou',
    descriptionKey: 'demoSettings.forYouHint',
    apply: {
      nav: ['for-you'],
      routes: ['for-you'],
      flags: ['enable-suggestions'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'contracts',
    group: 'navigation',
    labelKey: 'demoSettings.contracts',
    descriptionKey: 'demoSettings.contractsHint',
    apply: {
      nav: ['contracts'],
      routes: ['contracts'],
      flags: ['enable-contracts'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'passwords',
    group: 'navigation',
    labelKey: 'demoSettings.passwords',
    descriptionKey: 'demoSettings.passwordsHint',
    apply: {
      nav: ['passwords'],
      routes: ['passwords'],
      flags: ['enable-passwords-v1'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'reviews',
    group: 'navigation',
    labelKey: 'demoSettings.reviews',
    descriptionKey: 'demoSettings.reviewsHint',
    apply: {
      nav: ['reviews'],
      routes: ['reviews', 'pr'],
      promotions: ['pull-request-repositories'],
      flags: ['enable-tasks-reviews'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'activity',
    group: 'navigation',
    labelKey: 'demoSettings.activity',
    descriptionKey: 'demoSettings.activityHint',
    apply: {
      nav: ['activity'],
      routes: ['activity'],
      flags: ['enable-activity-feed'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'external',
    group: 'navigation',
    labelKey: 'demoSettings.external',
    descriptionKey: 'demoSettings.externalHint',
    apply: {
      nav: ['external'],
      routes: ['external'],
      flags: ['enable-whatsapp-linked'],
    },
  }),
  /* @__PURE__ */ part({
    id: 'favorites',
    group: 'navigation',
    labelKey: 'demoSettings.favorites',
    descriptionKey: 'demoSettings.favoritesHint',
    apply: { direct: true },
  }),
  /* @__PURE__ */ part({
    id: 'recents',
    group: 'navigation',
    labelKey: 'demoSettings.recents',
    descriptionKey: 'demoSettings.recentsHint',
    apply: { nav: ['recent'], routes: ['recent'], direct: true },
  }),

  // AI -----------------------------------------------------------------------
  /* @__PURE__ */ part({
    id: 'home-composer',
    group: 'ai',
    labelKey: 'demoSettings.homeComposer',
    descriptionKey: 'demoSettings.homeComposerHint',
    apply: { direct: true },
  }),
  /* @__PURE__ */ part({
    id: 'model-picker',
    group: 'ai',
    labelKey: 'demoSettings.modelPicker',
    descriptionKey: 'demoSettings.modelPickerHint',
    apply: { direct: true },
  }),
  /* @__PURE__ */ part({
    id: 'voice-input',
    group: 'ai',
    labelKey: 'demoSettings.voiceInput',
    descriptionKey: 'demoSettings.voiceInputHint',
    apply: { direct: true },
  }),
  /* @__PURE__ */ part({
    id: 'ai-entries',
    group: 'ai',
    labelKey: 'demoSettings.aiEntries',
    descriptionKey: 'demoSettings.aiEntriesHint',
    apply: { chapters: ['ki-assistent'], commands: ['ask-ai'], direct: true },
  }),

  // Integrations -------------------------------------------------------------
  /* @__PURE__ */ part({
    id: 'integrations-settings',
    group: 'integrations',
    labelKey: 'demoSettings.integrationsSettings',
    descriptionKey: 'demoSettings.integrationsSettingsHint',
    apply: { settingsTabs: ['Connected'], promotions: ['home-setup'] },
  }),
  /* @__PURE__ */ part({
    id: 'import-cards',
    group: 'integrations',
    labelKey: 'demoSettings.importCards',
    descriptionKey: 'demoSettings.importCardsHint',
    apply: { promotions: ['import:*'], direct: true },
  }),

  // Demo layer (only with `?demo-tools`) -------------------------------------
  /* @__PURE__ */ part({
    id: 'demo-agent',
    group: 'demo',
    labelKey: 'demoSettings.demoAgent',
    descriptionKey: 'demoSettings.demoAgentHint',
    toolsOnly: true,
    apply: { reload: true },
  }),
  /* @__PURE__ */ part({
    id: 'demo-studio',
    group: 'demo',
    labelKey: 'demoSettings.demoStudio',
    descriptionKey: 'demoSettings.demoStudioHint',
    toolsOnly: true,
    apply: {
      nav: ['branding-studio'],
      routes: ['branding-studio'],
      chapters: ['branding'],
      direct: true,
    },
  }),
  /* @__PURE__ */ part({
    id: 'demo-booking-simulator',
    group: 'demo',
    labelKey: 'demoSettings.demoBookingSimulator',
    descriptionKey: 'demoSettings.demoBookingSimulatorHint',
    toolsOnly: true,
    apply: { routes: ['booking-simulator'], direct: true },
  }),
  /* @__PURE__ */ part({
    id: 'demo-variants',
    group: 'demo',
    labelKey: 'demoSettings.demoVariants',
    descriptionKey: 'demoSettings.demoVariantsHint',
    toolsOnly: true,
    apply: { routes: ['variants'], direct: true },
  }),
  /* @__PURE__ */ part({
    id: 'demo-webmcp',
    group: 'demo',
    labelKey: 'demoSettings.demoWebmcp',
    descriptionKey: 'demoSettings.demoWebmcpHint',
    toolsOnly: true,
    apply: { direct: true },
  }),
  /* @__PURE__ */ part({
    // Opt-in: agents at work in the background (`../simulation/`). Read once
    // per page by the installer; a link turns it on without the tools.
    id: 'demo-simulation',
    group: 'demo',
    labelKey: 'demoSettings.demoSimulation',
    descriptionKey: 'demoSettings.demoSimulationHint',
    shownByDefault: false,
    toolsOnly: true,
    apply: { reload: true },
  }),
  /* @__PURE__ */ part({
    id: 'demo-start-dialog',
    group: 'demo',
    labelKey: 'demoSettings.demoStartDialog',
    descriptionKey: 'demoSettings.demoStartDialogHint',
    toolsOnly: true,
    apply: { direct: true },
  }),
  /* @__PURE__ */ part({
    id: 'demo-launcher',
    group: 'demo',
    labelKey: 'demoSettings.demoLauncher',
    descriptionKey: 'demoSettings.demoLauncherHint',
    toolsOnly: true,
    // Without the button the live agent opens the controls through the shell
    // (`desktopDemoControlsSteps`), so no chapter goes away with it.
    apply: { direct: true },
  }),
];

const PART_IDS: ReadonlySet<string> = /* @__PURE__ */ new Set(
  DEMO_PARTS.map((entry) => entry.id)
);

export function isDemoPartId(id: string): boolean {
  return PART_IDS.has(id);
}

/** Short names a link may use for a part (`?demo-show=simulation`). */
const PART_ALIASES: Readonly<Record<string, string>> = {
  simulation: 'demo-simulation',
};

/** The part id a link's name stands for: an alias's part, else the name. */
export function partIdOf(name: string): string {
  return Object.hasOwn(PART_ALIASES, name) ? PART_ALIASES[name]! : name;
}

export function demoPart(id: string): DemoPart | undefined {
  return DEMO_PARTS.find((entry) => entry.id === id);
}

/** Whether switching the part needs a reload: it turns a feature flag or is read at boot. */
export function partNeedsReload(entry: DemoPart): boolean {
  return entry.apply.reload === true || (entry.apply.flags?.length ?? 0) > 0;
}

type ApplyList = Exclude<
  keyof DemoPartApply,
  'direct' | 'reload' | 'keepsSettingsTabs'
>;

/** For one kind of switch: its ids, each with the parts that need it shown. */
function index(kind: ApplyList): ReadonlyMap<string, readonly string[]> {
  const result = new Map<string, string[]>();
  for (const entry of DEMO_PARTS) {
    for (const key of entry.apply[kind] ?? []) {
      result.set(key, [...(result.get(key) ?? []), entry.id]);
    }
  }
  return result;
}

export const PARTS_BY: Readonly<
  Record<ApplyList, ReadonlyMap<string, readonly string[]>>
> = {
  nav: /* @__PURE__ */ index('nav'),
  routes: /* @__PURE__ */ index('routes'),
  creatables: /* @__PURE__ */ index('creatables'),
  settingsTabs: /* @__PURE__ */ index('settingsTabs'),
  promotions: /* @__PURE__ */ index('promotions'),
  flags: /* @__PURE__ */ index('flags'),
  webmcpTools: /* @__PURE__ */ index('webmcpTools'),
  chapters: /* @__PURE__ */ index('chapters'),
  commands: /* @__PURE__ */ index('commands'),
};

/**
 * The parts a switch of this kind depends on: every one of them must be
 * shown. Promotion ids also match the entries that end in `*` by prefix.
 */
export function partsFor(kind: ApplyList, key: string): readonly string[] {
  const exact = PARTS_BY[kind].get(key) ?? [];
  if (kind !== 'promotions') return exact;
  const byPrefix = [...PARTS_BY.promotions].flatMap(([pattern, ids]) =>
    pattern.endsWith('*') && key.startsWith(pattern.slice(0, -1)) ? ids : []
  );
  return [...exact, ...byPrefix];
}

/**
 * Whether a part shows under a stored list of parts switched away from their
 * default: a part shown by default shows unless listed, an opt-in part only
 * when listed. Unknown ids count as shown by default.
 */
export function partShownIn(list: readonly string[], partId: string): boolean {
  const optIn = demoPart(partId)?.shownByDefault === false;
  return optIn ? list.includes(partId) : !list.includes(partId);
}

/** `list` with the part shown or not, as `partShownIn` reads it. */
export function withPartShown(
  list: readonly string[],
  partId: string,
  shown: boolean
): string[] {
  if (partShownIn(list, partId) === shown) return [...list];
  return list.includes(partId)
    ? list.filter((entry) => entry !== partId)
    : [...list, partId];
}

/** Whether a hidden part keeps a settings tab shown (`keepsSettingsTabs`). */
export function settingsTabKeptIn(
  hidden: readonly string[],
  tab: string
): boolean {
  return DEMO_PARTS.some(
    (part) =>
      part.apply.keepsSettingsTabs?.includes(tab) &&
      !partShownIn(hidden, part.id)
  );
}

/** Whether every part a switch depends on shows under the stored list. */
export function shownIn(
  hidden: readonly string[],
  kind: ApplyList,
  key: string
): boolean {
  return partsFor(kind, key).every((id) => partShownIn(hidden, id));
}

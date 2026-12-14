/**
 * The demo overview's cards (`ui/overview.tsx`, opened by the Demo button):
 * every look the gallery offers (`cards.ts`: brands and themes, UI kit
 * variants, logo header, onboarding and focus) plus the main features, one
 * card per favourite file kind (`seed/storage-drive-projects/favorites.ts`,
 * so a new kind gets its card by itself) and the demo's own options. Plain
 * data, so the screenshot script (`scripts/gallery-shots.ts`) lists the same
 * cards the overview shows.
 *
 * A card says what one click does (`OverviewAction`); the overview runs it.
 * Look cards keep their gallery id, so they share the gallery's screenshots.
 */
import type { TranslationKey } from '@app/lib/i18n';
import {
  DRIVE_FAVORITES,
  type DriveFavoriteKind,
} from '../seed/storage-drive-projects/favorites';
import {
  BRAND_LABELS,
  cardText,
  GALLERY_CARDS,
  type GalleryCard,
  MACRO_UI,
  THEME_LABELS,
} from './cards';
import { DASHBOARD_CARDS } from './dashboard-cards';

export type OverviewSection =
  | 'modules'
  | 'brands'
  | 'variants'
  | 'logo'
  | 'start'
  | 'features'
  | 'dashboards'
  | 'files'
  | 'options';

/**
 * The sections in page order: every module with its switch first
 * (`module-cards.ts`, drawn by `ui/module-section.tsx`, not a card of this
 * list), then the interfaces and looks, the features, the file kinds and the
 * demo's own options.
 */
export const OVERVIEW_SECTIONS: readonly OverviewSection[] = [
  'modules',
  'variants',
  'brands',
  'logo',
  'start',
  'features',
  'dashboards',
  'files',
  'options',
];

/** What the overview's shell does for a command card (`ui/overview.tsx`). */
export type OverviewCommand =
  | 'agent-tour'
  | 'agent-panel'
  | 'agent-call'
  | 'guide'
  | 'live-events'
  | 'restart'
  | 'onboarding'
  | 'sign-out'
  | 'reset'
  | 'about'
  | 'flags'
  | 'options'
  | 'gallery'
  | 'desktop-tabs'
  | 'workspace-theme'
  | 'live-together';

export type OverviewAction =
  /** Opens the look in this tab: the gallery card's link (`galleryLink`). */
  | { kind: 'look'; card: GalleryCard }
  /** Opens a page next to the demo's folder (the original Warmthunder copy). */
  | { kind: 'page'; path: string }
  /** Navigates the app to a hash route. */
  | { kind: 'route'; route: string }
  /** Opens the seeded favourite of that kind (`gallery/open-target.ts`). */
  | { kind: 'file'; file: DriveFavoriteKind }
  | { kind: 'command'; command: OverviewCommand };

/** What a card needs to be offered at all. */
/**
 * A part id of `settings/parts.ts` (`DEMO_PARTS`), the agent, the hosted
 * site, or the "Zusammen live" transport (`live-together/request.ts`).
 */
export type OverviewNeed = { part: string } | 'agent' | 'hosted' | 'live';

export type OverviewCard = {
  /** Stable: screenshot files and the manifest are named by it. */
  id: string;
  section: OverviewSection;
  title: TranslationKey;
  hint: TranslationKey;
  /** Shown after the title (a look's brand). */
  subtitle?: TranslationKey;
  /** A look's colour mode, shown as a badge. */
  theme?: TranslationKey;
  action: OverviewAction;
  needs?: readonly OverviewNeed[];
  /** Added since the last demo release: marked NEU in the overview. */
  isNew?: boolean;
};

type Text = { title: TranslationKey; hint: TranslationKey };

function lookCard(card: GalleryCard): OverviewCard {
  const text = cardText(card);
  const section: OverviewSection =
    card.section === 'kits'
      ? card.ui === MACRO_UI
        ? 'brands'
        : 'variants'
      : card.section;
  return {
    id: card.id,
    section,
    title: text.title,
    hint: text.hint,
    subtitle: BRAND_LABELS[card.brand],
    theme: THEME_LABELS[card.theme],
    action: { kind: 'look', card },
    needs: card.ui === MACRO_UI ? undefined : [{ part: 'demo-variants' }],
  };
}

/** The original Warmthunder copy, beside the demo on the hosted site only. */
export const ORIGINAL_WARMTHUNDER_PATH =
  '../warmthunder-original/?demo-tools#/variants/warmthunder';

const ORIGINAL_WARMTHUNDER: OverviewCard = {
  id: 'variant-warmthunder-original',
  section: 'variants',
  title: 'demoOverview.variantOriginal',
  hint: 'demoOverview.variantOriginalHint',
  action: { kind: 'page', path: ORIGINAL_WARMTHUNDER_PATH },
  needs: ['hosted', { part: 'demo-variants' }],
};

/** The live scene "Agents find leads", started by the link's `?demo-live`. */
export const LEAD_HUNT_PATH = '?demo-live=lead-hunt';

type FeatureSpec = Text & {
  id: string;
  action: OverviewAction;
  needs?: readonly OverviewNeed[];
};

const FEATURES: readonly FeatureSpec[] = [
  {
    id: 'agent-tour',
    title: 'demoOverview.featureAgentTour',
    hint: 'demoOverview.featureAgentTourHint',
    action: { kind: 'command', command: 'agent-tour' },
    needs: ['agent'],
  },
  {
    id: 'agent-call',
    title: 'demoOverview.featureAgentCall',
    hint: 'demoOverview.featureAgentCallHint',
    action: { kind: 'command', command: 'agent-call' },
    needs: ['agent'],
  },
  {
    // The live scene `lead-hunt` (`lead-hunt/`): a link opens it in a new tab,
    // where the page starts it once the app is shown (`live-edit/boot.ts`).
    id: 'lead-hunt',
    title: 'demoLeadHunt.sceneTitle',
    hint: 'demoLeadHunt.cardHint',
    action: { kind: 'page', path: LEAD_HUNT_PATH },
    needs: [{ part: 'agents' }, { part: 'mail' }, { part: 'databases' }],
  },
  {
    id: 'agent-panel',
    title: 'demoOverview.featureAgentPanel',
    hint: 'demoOverview.featureAgentPanelHint',
    action: { kind: 'command', command: 'agent-panel' },
    needs: ['agent'],
  },
  {
    id: 'guide',
    title: 'demoOverview.featureGuide',
    hint: 'demoOverview.featureGuideHint',
    action: { kind: 'command', command: 'guide' },
  },
  {
    // Opens the start screen of "Zusammen live" (`live-together/`), as the
    // demo controls and `?demo-connect=1` do.
    id: 'live-together',
    title: 'demoOverview.featureLiveTogether',
    hint: 'demoOverview.featureLiveTogetherHint',
    action: { kind: 'command', command: 'live-together' },
    needs: ['live'],
  },
  {
    // Switches the mode on or off with a reload (`desktop-tabs/state.ts`).
    id: 'desktop-tabs',
    title: 'demoDesktopTabs.cardTitle',
    hint: 'demoDesktopTabs.cardHint',
    action: { kind: 'command', command: 'desktop-tabs' },
  },
  {
    // Switches the theme on or off with a reload (`workspace-theme/state.ts`).
    id: 'workspace-theme',
    title: 'demoWorkspaceTheme.cardTitle',
    hint: 'demoWorkspaceTheme.cardHint',
    action: { kind: 'command', command: 'workspace-theme' },
  },
  {
    // The Netzplan (`netzplan/`): systems, states and connections, as a map
    // or a list; also opened by `?demo-map=1`.
    id: 'netzplan',
    title: 'demoNetzplan.cardTitle',
    hint: 'demoNetzplan.cardHint',
    action: { kind: 'route', route: '/netzplan' },
  },
  {
    id: 'booking',
    title: 'demoOverview.featureBooking',
    hint: 'demoOverview.featureBookingHint',
    action: { kind: 'route', route: '/booking-simulator' },
    needs: [{ part: 'demo-booking-simulator' }],
  },
  {
    id: 'scheduling',
    title: 'demoOverview.featureScheduling',
    hint: 'demoOverview.featureSchedulingHint',
    action: { kind: 'route', route: '/scheduling' },
    needs: [{ part: 'scheduling' }],
  },
  {
    id: 'studio',
    title: 'demoOverview.featureStudio',
    hint: 'demoOverview.featureStudioHint',
    action: { kind: 'route', route: '/branding-studio/gallery' },
    needs: [{ part: 'demo-studio' }],
  },
  {
    id: 'studio-fonts',
    title: 'demoOverview.featureStudioFonts',
    hint: 'demoOverview.featureStudioFontsHint',
    action: { kind: 'route', route: '/branding-studio/typography' },
    needs: [{ part: 'demo-studio' }],
  },
  {
    id: 'studio-logo',
    title: 'demoOverview.featureStudioLogo',
    hint: 'demoOverview.featureStudioLogoHint',
    action: { kind: 'route', route: '/branding-studio/logo' },
    needs: [{ part: 'demo-studio' }],
  },
  {
    id: 'crm',
    title: 'demoOverview.featureCrm',
    hint: 'demoOverview.featureCrmHint',
    action: { kind: 'route', route: '/companies' },
    needs: [{ part: 'crm' }],
  },
  {
    id: 'contracts',
    title: 'demoOverview.featureContracts',
    hint: 'demoOverview.featureContractsHint',
    action: { kind: 'route', route: '/contracts' },
    needs: [{ part: 'contracts' }],
  },
  {
    id: 'boards',
    title: 'demoOverview.featureBoards',
    hint: 'demoOverview.featureBoardsHint',
    action: { kind: 'route', route: '/tasks' },
    needs: [{ part: 'tasks' }],
  },
  {
    id: 'mail',
    title: 'demoOverview.featureMail',
    hint: 'demoOverview.featureMailHint',
    action: { kind: 'route', route: '/mail' },
    needs: [{ part: 'mail' }],
  },
  {
    id: 'calendar',
    title: 'demoOverview.featureCalendar',
    hint: 'demoOverview.featureCalendarHint',
    action: { kind: 'route', route: '/calendar' },
    needs: [{ part: 'calendar' }],
  },
  {
    id: 'channels',
    title: 'demoOverview.featureChannels',
    hint: 'demoOverview.featureChannelsHint',
    action: { kind: 'route', route: '/channels' },
    needs: [{ part: 'channels' }],
  },
  {
    id: 'calls',
    title: 'demoOverview.featureCalls',
    hint: 'demoOverview.featureCallsHint',
    action: { kind: 'route', route: '/calls' },
    needs: [{ part: 'calls' }],
  },
  {
    id: 'drive',
    title: 'demoOverview.featureDrive',
    hint: 'demoOverview.featureDriveHint',
    action: { kind: 'route', route: '/drive' },
    needs: [{ part: 'drive' }],
  },
  {
    id: 'agents',
    title: 'demoOverview.featureAgents',
    hint: 'demoOverview.featureAgentsHint',
    action: { kind: 'route', route: '/agents' },
    needs: [{ part: 'agents' }],
  },
];

/**
 * What each favourite kind is called. A kind without its own words (one
 * added to the favourites later) shows the generic file label and its id.
 */
export const FILE_TEXT: Partial<Record<string, Text>> = {
  chat: { title: 'demoOverview.fileChat', hint: 'demoOverview.fileChatHint' },
  word: { title: 'demoOverview.fileWord', hint: 'demoOverview.fileWordHint' },
  pdf: { title: 'demoOverview.filePdf', hint: 'demoOverview.filePdfHint' },
  excel: {
    title: 'demoOverview.fileExcel',
    hint: 'demoOverview.fileExcelHint',
  },
  spreadsheet: {
    title: 'demoOverview.fileSpreadsheet',
    hint: 'demoOverview.fileSpreadsheetHint',
  },
  powerpoint: {
    title: 'demoOverview.filePowerpoint',
    hint: 'demoOverview.filePowerpointHint',
  },
  markdown: {
    title: 'demoOverview.fileMarkdown',
    hint: 'demoOverview.fileMarkdownHint',
  },
  canvas: {
    title: 'demoOverview.fileCanvas',
    hint: 'demoOverview.fileCanvasHint',
  },
  image: {
    title: 'demoOverview.fileImage',
    hint: 'demoOverview.fileImageHint',
  },
  video: {
    title: 'demoOverview.fileVideo',
    hint: 'demoOverview.fileVideoHint',
  },
  contract: {
    title: 'demoOverview.fileContract',
    hint: 'demoOverview.fileContractHint',
  },
  code: { title: 'demoOverview.fileCode', hint: 'demoOverview.fileCodeHint' },
  folder: {
    title: 'demoOverview.fileFolder',
    hint: 'demoOverview.fileFolderHint',
  },
  'task-project': {
    title: 'demoOverview.fileTaskProject',
    hint: 'demoOverview.fileTaskProjectHint',
  },
  database: {
    title: 'demoOverview.fileDatabase',
    hint: 'demoOverview.fileDatabaseHint',
  },
  form: { title: 'demoOverview.fileForm', hint: 'demoOverview.fileFormHint' },
  channel: {
    title: 'demoOverview.fileChannel',
    hint: 'demoOverview.fileChannelHint',
  },
  'email-thread': {
    title: 'demoOverview.fileEmailThread',
    hint: 'demoOverview.fileEmailThreadHint',
  },
  call: { title: 'demoOverview.fileCall', hint: 'demoOverview.fileCallHint' },
  'crm-company': {
    title: 'demoOverview.fileCrmCompany',
    hint: 'demoOverview.fileCrmCompanyHint',
  },
  svg: { title: 'demoOverview.fileSvg', hint: 'demoOverview.fileSvgHint' },
  html: { title: 'demoOverview.fileHtml', hint: 'demoOverview.fileHtmlHint' },
  photoshop: {
    title: 'demoOverview.filePhotoshop',
    hint: 'demoOverview.filePhotoshopHint',
  },
  illustrator: {
    title: 'demoOverview.fileIllustrator',
    hint: 'demoOverview.fileIllustratorHint',
  },
  figma: {
    title: 'demoOverview.fileFigma',
    hint: 'demoOverview.fileFigmaHint',
  },
  'agent-page': {
    title: 'demoOverview.fileAgentPage',
    hint: 'demoOverview.fileAgentPageHint',
  },
};

/**
 * The demo part a favourite kind belongs to (`settings/parts.ts`): with the
 * part switched off, its card is not offered, since the demo hides the
 * item's view. Kinds that are plain documents need no part.
 */
export const FILE_PARTS: Partial<Record<string, string>> = {
  chat: 'agents',
  'crm-company': 'crm',
  contract: 'contracts',
  call: 'calls',
  channel: 'channels',
  'email-thread': 'mail',
  database: 'databases',
  'task-project': 'tasks',
  folder: 'drive',
};

const FILE_FALLBACK: Text = {
  title: 'demoOverview.fileOther',
  hint: 'demoOverview.fileOtherHint',
};

export function fileText(kind: string): Text {
  return FILE_TEXT[kind] ?? FILE_FALLBACK;
}

function fileNeeds(kind: string): readonly OverviewNeed[] | undefined {
  const part = FILE_PARTS[kind];
  return part ? [{ part }] : undefined;
}

type OptionSpec = Text & { id: string; command: OverviewCommand };

const OPTIONS: readonly OptionSpec[] = [
  {
    id: 'options',
    title: 'demoOverview.optionSettings',
    hint: 'demoOverview.optionSettingsHint',
    command: 'options',
  },
  {
    id: 'live-events',
    title: 'demoOverview.optionLiveEvents',
    hint: 'demoOverview.optionLiveEventsHint',
    command: 'live-events',
  },
  {
    id: 'restart',
    title: 'demoOverview.optionRestart',
    hint: 'demoOverview.optionRestartHint',
    command: 'restart',
  },
  {
    id: 'onboarding',
    title: 'demoOverview.optionOnboarding',
    hint: 'demoOverview.optionOnboardingHint',
    command: 'onboarding',
  },
  {
    id: 'sign-out',
    title: 'demoOverview.optionSignOut',
    hint: 'demoOverview.optionSignOutHint',
    command: 'sign-out',
  },
  {
    id: 'reset',
    title: 'demoOverview.optionReset',
    hint: 'demoOverview.optionResetHint',
    command: 'reset',
  },
  {
    id: 'flags',
    title: 'demoOverview.optionFlags',
    hint: 'demoOverview.optionFlagsHint',
    command: 'flags',
  },
  {
    id: 'about',
    title: 'demoOverview.optionAbout',
    hint: 'demoOverview.optionAboutHint',
    command: 'about',
  },
  {
    id: 'gallery',
    title: 'demoOverview.optionGallery',
    hint: 'demoOverview.optionGalleryHint',
    command: 'gallery',
  },
];

/** Cards added in this release; the overview marks them NEU. */
const NEW_CARD_IDS: ReadonlySet<string> = new Set([
  'feature-agent-call',
  'feature-lead-hunt',
  'feature-desktop-tabs',
  'feature-workspace-theme',
  'feature-netzplan',
  'feature-live-together',
  'file-photoshop',
  'file-illustrator',
  'file-figma',
  'file-svg',
  'file-html',
  'file-agent-page',
]);

function buildCards(): OverviewCard[] {
  const cards = buildCardList();
  return cards.map((card) =>
    NEW_CARD_IDS.has(card.id) ? { ...card, isNew: true } : card
  );
}

function buildCardList(): OverviewCard[] {
  const looks = GALLERY_CARDS.map(lookCard);
  return [
    ...FEATURES.map(
      (feature): OverviewCard => ({
        id: `feature-${feature.id}`,
        section: 'features',
        title: feature.title,
        hint: feature.hint,
        action: feature.action,
        needs: feature.needs,
      })
    ),
    ...DASHBOARD_CARDS,
    ...DRIVE_FAVORITES.map(
      (favorite): OverviewCard => ({
        id: `file-${favorite.kind}`,
        section: 'files',
        ...fileText(favorite.kind),
        action: { kind: 'file', file: favorite.kind },
        needs: fileNeeds(favorite.kind),
      })
    ),
    ...looks.filter((card) => card.section === 'brands'),
    ...looks.filter((card) => card.section === 'variants'),
    ORIGINAL_WARMTHUNDER,
    ...looks.filter((card) => card.section === 'start'),
    ...looks.filter((card) => card.section === 'logo'),
    ...OPTIONS.map(
      (option): OverviewCard => ({
        id: `option-${option.id}`,
        section: 'options',
        title: option.title,
        hint: option.hint,
        action: { kind: 'command', command: option.command },
      })
    ),
  ];
}

export const OVERVIEW_CARDS: readonly OverviewCard[] = buildCards();

export const OVERVIEW_SECTION_LABELS: Record<OverviewSection, Text> = {
  modules: {
    title: 'demoOverview.sectionModules',
    hint: 'demoOverview.sectionModulesHint',
  },
  features: {
    title: 'demoOverview.sectionFeatures',
    hint: 'demoOverview.sectionFeaturesHint',
  },
  dashboards: {
    title: 'demoOverview.sectionDashboards',
    hint: 'demoOverview.sectionDashboardsHint',
  },
  files: {
    title: 'demoOverview.sectionFiles',
    hint: 'demoOverview.sectionFilesHint',
  },
  brands: {
    title: 'demoOverview.sectionBrands',
    hint: 'demoOverview.sectionBrandsHint',
  },
  variants: {
    title: 'demoOverview.sectionVariants',
    hint: 'demoOverview.sectionVariantsHint',
  },
  start: {
    title: 'demoGallery.sectionStart',
    hint: 'demoGallery.sectionStartHint',
  },
  logo: {
    title: 'demoGallery.sectionLogo',
    hint: 'demoGallery.sectionLogoHint',
  },
  options: {
    title: 'demoOverview.sectionOptions',
    hint: 'demoOverview.sectionOptionsHint',
  },
};

/** What decides whether a card is offered, read from the page by the caller. */
export type OverviewEnv = {
  agent: boolean;
  hosted: boolean;
  /** The live transport is on the page (`liveTogetherAvailable`). */
  live: boolean;
  part: (id: string) => boolean;
};

export function cardOffered(card: OverviewCard, env: OverviewEnv): boolean {
  return (card.needs ?? []).every((need) => {
    if (need === 'agent') return env.agent;
    if (need === 'hosted') return env.hosted;
    if (need === 'live') return env.live;
    return env.part(need.part);
  });
}

/**
 * Whether the page is the hosted demo, where the original Warmthunder copy
 * sits beside it: served over http(s) from a host other than this machine.
 */
export function isHostedPage(href: string): boolean {
  try {
    const url = new URL(href);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    return !/^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0)$/.test(
      url.hostname
    );
  } catch {
    return false;
  }
}

/** The address of a `page` action, next to the demo's folder at `base`. */
export function pageHref(base: string, path: string): string {
  return new URL(path, base).href;
}

export type OverviewFilter = {
  section: OverviewSection | 'all';
  /** Words the card's texts must all contain, in any case. */
  query: string;
};

/**
 * The cards a filter keeps. `text` gives a card's searchable words (its
 * title, hint, brand and mode in the interface language).
 */
export function filterOverview(
  cards: readonly OverviewCard[],
  filter: OverviewFilter,
  text: (card: OverviewCard) => string
): OverviewCard[] {
  const words = filter.query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return cards.filter((card) => {
    if (filter.section !== 'all' && card.section !== filter.section) {
      return false;
    }
    if (words.length === 0) return true;
    const haystack = text(card).toLocaleLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/** Whether a card can be photographed by opening it in the app. */
export function shotOf(card: OverviewCard): 'look' | 'app' | undefined {
  if (card.action.kind === 'look') return 'look';
  if (card.action.kind === 'page') return undefined;
  if (card.action.kind === 'command') {
    // Reloads, sign-outs and a new tab show nothing worth a shot.
    return [
      'restart',
      'onboarding',
      'sign-out',
      'gallery',
      'live-events',
    ].includes(card.action.command)
      ? undefined
      : 'app';
  }
  return 'app';
}

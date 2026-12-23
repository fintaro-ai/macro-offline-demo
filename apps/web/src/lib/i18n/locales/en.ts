import accountManager from './en/account-manager';
import activity from './en/activity';
import agentAutoArchive from './en/agent-auto-archive';
import agentCards from './en/agent-cards';
import agentChat from './en/agent-chat';
import agentComposer from './en/agent-composer';
import agentControls from './en/agent-controls';
import agentDashboards from './en/agent-dashboards';
import agentFeedback from './en/agent-feedback';
import agentJobs from './en/agent-jobs';
import agentNavigation from './en/agent-navigation';
import agentPermissions from './en/agent-permissions';
import agentPermissionsChat from './en/agent-permissions-chat';
import agentRequests from './en/agent-requests';
import agentScreen from './en/agent-screen';
import agentSend from './en/agent-send';
import agentSetup from './en/agent-setup';
import agentThreadReplies from './en/agent-thread-replies';
import agentWork from './en/agent-work';
import appearance from './en/appearance';
import artifacts from './en/artifacts';
import auth from './en/auth';
import bookingDemo from './en/booking-demo';
import bookingUx from './en/booking-ux';
import brandingStudio from './en/branding-studio';
import calendar from './en/calendar';
import calendarPrompt from './en/calendar-prompt';
import calendarSettings from './en/calendar-settings';
import calls from './en/calls';
import channelComposer from './en/channel-composer';
import channelLabels from './en/channel-labels';
import channelLinkPreviews from './en/channel-link-previews';
import channelNotificationStacks from './en/channel-notification-stacks';
import channelSections from './en/channel-sections';
import channelSidebar from './en/channel-sidebar';
import channelView from './en/channel-view';
import commandMenu from './en/command-menu';
import commands from './en/commands';
import common from './en/common';
import computers from './en/computers';
import connectorImport from './en/connector-import';
import contracts from './en/contracts';
import coreUi from './en/core-ui';
import create from './en/create';
import crm from './en/crm';
import databaseAnswers from './en/database-answers';
import databaseSyncs from './en/database-syncs';
import dateGroups from './en/date-groups';
import dateLabels from './en/date-labels';
import demo from './en/demo';
import demoAgentCommands from './en/demo-agent-commands';
import demoDashboards from './en/demo-dashboards';
import demoDesktopTabs from './en/demo-desktop-tabs';
import demoFinance from './en/demo-finance';
import demoFocus from './en/demo-focus';
import demoGallery from './en/demo-gallery';
import demoLeadHunt from './en/demo-lead-hunt';
import demoLiveEdit from './en/demo-live-edit';
import demoLiveRecords from './en/demo-live-records';
import demoLiveTeam from './en/demo-live-team';
import demoLiveTogether from './en/demo-live-together';
import demoNetzplan from './en/demo-netzplan';
import demoOverview from './en/demo-overview';
import demoSettings from './en/demo-settings';
import demoSynclogin from './en/demo-synclogin';
import demoTelephony from './en/demo-telephony';
import demoVariants from './en/demo-variants';
import demoWorkspaceTheme from './en/demo-workspace-theme';
import dialpad from './en/dialpad';
import dictation from './en/dictation';
import docEditor from './en/doc-editor';
import drive from './en/drive';
import dynamicUi from './en/dynamic-ui';
import emailCompose from './en/email-compose';
import emailMessage from './en/email-message';
import emailThread from './en/email-thread';
import emailViews from './en/email-views';
import entityActions from './en/entity-actions';
import entityIcons from './en/entity-icons';
import githubConnect from './en/github-connect';
import home from './en/home';
import homeWidgets from './en/home-widgets';
import hotkeyProfiles from './en/hotkey-profiles';
import htmlPreview from './en/html-preview';
import imap from './en/imap';
import importJobs from './en/import-jobs';
import itemNouns from './en/item-nouns';
import localRuntime from './en/local-runtime';
import mailView from './en/mail-view';
import markdownEditor from './en/markdown-editor';
import mcpClients from './en/mcp-clients';
import meetingsUi from './en/meetings-ui';
import mobile from './en/mobile';
import nav from './en/nav';
import notificationsInbox from './en/notifications-inbox';
import onboarding from './en/onboarding';
import passwords from './en/passwords';
import prPage from './en/pr-page';
import projectsView from './en/projects-view';
import promptBlock from './en/prompt-block';
import queryToasts from './en/query-toasts';
import routineDrafts from './en/routine-drafts';
import routineFilters from './en/routine-filters';
import routineMenu from './en/routine-menu';
import routineSchedule from './en/routine-schedule';
import routineSuggestions from './en/routine-suggestions';
import routinesList from './en/routines-list';
import runtimeSharing from './en/runtime-sharing';
import scheduling from './en/scheduling';
import schedulingGuest from './en/scheduling-guest';
import searchOperators from './en/search-operators';
import searchResults from './en/search-results';
import settingsAccount from './en/settings-account';
import settingsAppearance from './en/settings-appearance';
import settingsBilling from './en/settings-billing';
import settingsDock from './en/settings-dock';
import settingsDownloads from './en/settings-downloads';
import settingsEmail from './en/settings-email';
import settingsLanguage from './en/settings-language';
import settingsNativeApp from './en/settings-native-app';
import settingsNav from './en/settings-nav';
import settingsNotifications from './en/settings-notifications';
import settingsShortcuts from './en/settings-shortcuts';
import settingsTeam from './en/settings-team';
import settingsTeams from './en/settings-teams';
import shortcuts from './en/shortcuts';
import sidebarTabs from './en/sidebar-tabs';
import splitMenu from './en/split-menu';
import subRoutines from './en/sub-routines';
import suggestions from './en/suggestions';
import tabs from './en/tabs';
import tasksView from './en/tasks-view';
import teamAgents from './en/team-agents';
import teamMembers from './en/team-members';
import timeTracking from './en/time-tracking';
import tours from './en/tours';
import tutorials from './en/tutorials';
import viewMenus from './en/view-menus';
import workspaceBrain from './en/workspace-brain';
import workspaceChat from './en/workspace-chat';
import workspaceDashboard from './en/workspace-dashboard';
import workspaceIt from './en/workspace-it';
import workspaceShell from './en/workspace-shell';
import workspaceWork from './en/workspace-work';

/**
 * English, the source catalog. Each namespace lives in its own file under
 * `./en`; translations in `./<language>.ts` mirror these keys.
 */
export default {
  activity,
  routineSchedule,
  connectorImport,
  settingsNotifications,
  settingsAccount,
  agentAutoArchive,
  agentCards,
  agentChat,
  agentDashboards,
  appearance,
  bookingDemo,
  bookingUx,
  calendarSettings,
  scheduling,
  schedulingGuest,
  brandingStudio,
  agentControls,
  agentFeedback,
  agentJobs,
  agentNavigation,
  agentSend,
  agentPermissions,
  agentPermissionsChat,
  agentRequests,
  agentScreen,
  accountManager,
  agentSetup,
  githubConnect,
  homeWidgets,
  agentThreadReplies,
  agentWork,
  artifacts,
  calendar,
  calendarPrompt,
  calls,
  channelComposer,
  channelLabels,
  channelLinkPreviews,
  channelNotificationStacks,
  channelSections,
  channelSidebar,
  channelView,
  coreUi,
  dateLabels,
  docEditor,
  emailCompose,
  emailMessage,
  itemNouns,
  meetingsUi,
  commandMenu,
  commands,
  common,
  computers,
  create,
  contracts,
  crm,
  dialpad,
  dynamicUi,
  databaseAnswers,
  demo,
  demoAgentCommands,
  demoDashboards,
  demoDesktopTabs,
  demoFinance,
  demoFocus,
  demoGallery,
  demoLeadHunt,
  demoLiveEdit,
  demoLiveTogether,
  demoLiveRecords,
  demoLiveTeam,
  demoNetzplan,
  demoOverview,
  demoSettings,
  demoTelephony,
  demoVariants,
  demoWorkspaceTheme,
  demoSynclogin,
  databaseSyncs,
  dateGroups,
  dictation,
  drive,
  emailThread,
  emailViews,
  entityActions,
  hotkeyProfiles,
  htmlPreview,
  entityIcons,
  importJobs,
  imap,
  suggestions,
  localRuntime,
  mailView,
  markdownEditor,
  mcpClients,
  mobile,
  nav,
  notificationsInbox,
  passwords,
  prPage,
  projectsView,
  promptBlock,
  queryToasts,
  routineDrafts,
  routineFilters,
  routineMenu,
  routineSuggestions,
  routinesList,
  settingsBilling,
  settingsDock,
  settingsEmail,
  runtimeSharing,
  searchOperators,
  searchResults,
  settingsLanguage,
  settingsNativeApp,
  settingsDownloads,
  settingsNav,
  settingsShortcuts,
  shortcuts,
  settingsTeam,
  settingsTeams,
  splitMenu,
  subRoutines,
  tabs,
  tasksView,
  teamAgents,
  teamMembers,
  timeTracking,
  tutorials,
  viewMenus,
  agentComposer,
  auth,
  home,
  workspaceBrain,
  workspaceChat,
  workspaceDashboard,
  workspaceIt,
  sidebarTabs,
  workspaceShell,
  workspaceWork,
  onboarding,
  settingsAppearance,
  tours,
};

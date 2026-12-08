// Demo builds only (src/demo/booking): the booking page simulator, the
// simulated calendar sign-in and the calendar Sync log in the demo controls.
export default {
  // Provider names (no logos: the demo never copies a provider's marks).
  providerGoogle: 'Google',
  providerOutlook: 'Microsoft Outlook',

  // The Sync log section of the demo controls.
  syncLogTitle: 'Calendar sync log',
  syncLogEmpty:
    'No calendar connected yet. Connect Google or Microsoft Outlook in Settings → Calendar.',
  syncLogConnect: 'Connect a calendar',
  syncLogConnectDescription: 'Settings → Calendar, with a simulated sign-in',
  syncLogSimulator: 'Booking page simulator',
  syncLogSimulatorDescription: 'Phone, tablet and desktop side by side',
  syncLogSyncNow: 'Sync now',
  syncLogSyncNowLabel: 'Sync {{email}} now',
  syncLogLastSync: 'Last synced {{time}}',
  syncLogClear: 'Clear log',
  syncLogAccounts: 'Connected accounts',
  syncLogEntries: 'Log',
  syncLogNoEntries: 'Nothing logged yet.',
  syncLogConnected: 'Connected',
  syncLogImported: {
    one: 'Imported {{count}} event',
    other: 'Imported {{count}} events',
  },
  syncLogUpdated: {
    one: '{{count}} change synced',
    other: '{{count}} changes synced',
  },
  syncLogUnchanged: 'Synced, no changes',
  syncLogConflicts: {
    one: '{{count}} conflict with your other calendars',
    other: '{{count}} conflicts with your other calendars',
  },
  syncLogDisconnected: {
    one: 'Disconnected, {{count}} event removed',
    other: 'Disconnected, {{count}} events removed',
  },

  // The simulated provider sign-in (#/demo-sign-in).
  signInBadge: 'Demo · simulated sign-in',
  signInTitle: 'Sign in with {{provider}}',
  signInDescription:
    'This step stands in for the sign-in page of {{provider}}. Nothing leaves this browser, and no real account is used.',
  signInAccount: 'Account',
  signInOtherAddress: 'Use another address',
  signInAddressLabel: 'Email address',
  signInAddressPlaceholder: 'name@example.com',
  signInAddressInvalid: 'Enter an email address.',
  signInReconnecting: 'Reconnecting {{email}}',
  signInScopes: 'Macro asks for access to:',
  signInScopeMail: 'Read, organize and send your email',
  signInScopeCalendar: 'See and edit the events in your calendars',
  signInScopeProfile: 'See your name and profile picture',
  signInCalendarNote:
    'After you allow access, the first sync imports the events of this account. Its busy times stop being offered on your booking links.',
  signInAllow: 'Allow',
  signInCancel: 'Cancel',
  signInExpired:
    'This sign-in has expired. Start again from Settings → Calendar.',
  signInBack: 'Back to Settings',

  // The booking page simulator (#/booking-simulator).
  simulatorTitle: 'Booking page simulator',
  // The live preview inside the booking page editor.
  livePreviewTab: 'Live',
  livePreviewHint:
    'The public booking page as a guest sees it, in Vienna time. Saved changes show here at once.',
  livePreviewOpen: 'Open all devices',
  livePreviewLoading: 'Loading the booking page…',
  simulatorSubtitle:
    'The real booking page, live on three devices. A booking made in any frame shows up next to it at once.',
  simulatorPresets: 'Variants',
  presetIndividual: 'Individual',
  presetIndividualDescription: 'Your own booking link',
  presetTeam: 'Team round robin',
  presetTeamDescription: 'The next free colleague takes the meeting',
  presetCollective: 'Team together',
  presetCollectiveDescription:
    'Every host joins; only times all of them have free',
  presetPortal: 'Customer portal',
  presetPortalDescription: 'Embedded in a company website with its branding',
  simulatorEventType: 'Event type',
  simulatorAllEventTypes: 'All event types',
  simulatorLanguage: 'Language',
  simulatorAppearance: 'Appearance',
  simulatorLight: 'Light',
  simulatorDark: 'Dark',
  simulatorBrand: 'Brand',
  simulatorTimeZone: 'Guest time zone',
  simulatorReload: 'Reload frames',
  simulatorDevices: 'Devices',
  simulatorFrameLoading: 'Loading the booking page…',
  devicePhone: 'Phone',
  deviceTablet: 'Tablet',
  deviceDesktop: 'Desktop',
  simulatorNoProfile:
    'There is no booking link for this variant yet. Create one in Booking links.',
  simulatorPortalHeading: 'Book an appointment',
  simulatorPortalNav: 'Customer portal',
  simulatorPortalHelp:
    'Pick a time that suits you. You will get a confirmation by email.',
  hostTitle: 'Host view',
  hostDescription: 'Bookings of this link, live from the demo backend',
  hostEmpty: 'No bookings yet. Book a time in one of the frames.',
  hostNew: 'New',
  hostOpenCalendar: 'Open calendar',
  hostOpenBookings: 'Open booking links',
  hostLive: 'Live',
  hostLastDevice: 'Last booking came from the {{device}} frame',
  hostStatusConfirmed: 'Confirmed',
  hostStatusPending: 'Awaiting approval',
  hostStatusCancelled: 'Cancelled',
  hostBusyTitle: 'Busy times from connected calendars',
  hostBusyNone:
    'No calendar connected. Connect Google or Outlook to hide their busy times.',
  hostBusyCount: {
    one: '{{count}} busy time this week is hidden from guests',
    other: '{{count}} busy times this week are hidden from guests',
  },
};

// Demo builds only (src/demo/gallery): the demo gallery (`?demo-gallery`),
// one page to browse and open every UI kit variant, brand, colour mode, logo
// header and start.
export default {
  title: 'Demo gallery',
  intro:
    'Every interface, brand and colour mode of the demo in one place. Open starts exactly that combination in a new tab; Copy link gives you the same link to share.',
  language: 'Language',
  panelOpen: 'Gallery of all variants',
  panelOpenHint: 'Browse every interface, brand and theme and open each one',

  filterUi: 'Interface',
  filterBrand: 'Brand',
  filterTheme: 'Colour mode',
  filterDevice: 'Device',
  filterAll: 'All',
  count: {
    one: '{{count}} combination',
    other: '{{count}} combinations',
  },
  empty: 'No combination matches these filters.',
  search: 'Search the gallery',

  uiMacro: 'Standard interface',
  uiMacroHint:
    'The original interface with its sidebar, as the plain demo shows it',
  brandMacro: 'Original brand',
  brandKira: 'Kira',
  brandFintaro: 'Fintaro',
  themeLight: 'Light',
  themeDark: 'Dark',
  deviceDesktop: 'Desktop',
  devicePhone: 'Phone',
  deviceBoth: 'Both',

  sectionKits: 'Interfaces and brands',
  sectionKitsHint:
    'Each UI kit variant and Macro’s own interface, under every brand, light and dark.',
  sectionLogo: 'Logo header',
  sectionLogoHint:
    'Where a brand puts its logo in Macro’s sidebar. The cards above use the workspace header.',
  sectionStart: 'Onboarding and focus',
  sectionStartHint:
    'The real onboarding of a new hire, on its own and with each focus mode.',

  logoWorkspace: 'Workspace header',
  logoWorkspaceHint:
    'The wordmark in a workspace header, the collapse button on hover, the brand’s mark on the collapsed rail.',
  logoClassic: 'Classic logo',
  logoClassicHint:
    'The wordmark beside the collapse button, as the demo first placed it.',
  startOnboarding: 'Onboarding',
  startOnboardingHint:
    'A new hire signs in for the first time and the real onboarding starts.',

  noShot: 'No screenshot yet',
  shotAlt: '{{title}}, {{device}}',
  open: 'Open',
  copyLink: 'Copy link',
};

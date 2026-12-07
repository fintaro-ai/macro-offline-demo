// Demo builds only (src/demo/focus): the focus modes, how the demo presents
// itself in the tour and while it is used, and the ready-made links for them.
export default {
  title: 'Focus mode',
  hint: 'How the demo presents itself, in the tour and while you use it. Applies at once.',
  modeClassic: 'Classic',
  modeClassicHint: 'The original app, unchanged.',
  modeReveal: 'Build step by step',
  modeRevealHint:
    'Sidebar, headers and dock appear as the tour reaches them, or when you click near them. Escape shows everything.',
  modeFocus: 'Focus',
  modeFocusHint: 'What is not in focus is softly blurred and dimmed.',
  modeStage: 'Stage',
  modeStageHint: 'The pane in focus stays where it is; the others step back.',
  modeQuiet: 'Quiet',
  modeQuietHint:
    'Sidebar, headers and dock fade out after a few idle seconds and return when you move.',
  linkKeep: 'As the visitor has it',
  linkPresetKiraFocus: 'Kira · Onboarding (focus)',
  linkPresetKiraFocusHint:
    'Like the light onboarding link, in focus mode: what the agent is not working on is softly blurred.',
  linkPresetKiraReveal: 'Kira · Onboarding (build up)',
  linkPresetKiraRevealHint:
    'Like the light onboarding link, built step by step: sidebar, headers and dock appear as the agent reaches them.',
};

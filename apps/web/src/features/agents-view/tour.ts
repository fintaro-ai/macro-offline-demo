import { VIEW_SHELL_TOUR } from '@app/components/view-shell/tour';
import { APP_TOUR } from '@app/features/command/sidebar/tour';
import { defineTranslatedTour } from '@app/features/tours/core/view-tour';
import { defineTourTargets } from '@ui/components/Tour';

export const AGENTS_TOUR = defineTourTargets('agents', [
  'modeSwitch',
  'rosterNav',
  'picker',
  'composer',
  'agentList',
  'agentSetup',
]);

const openRoster = {
  entry: [AGENTS_TOUR.rosterNav, VIEW_SHELL_TOUR.sidebarToggle],
  entryLabel: 'tours.agentsRosterEntry' as const,
};

export const agentsTour = defineTranslatedTour({
  id: 'agents',
  title: 'tours.agentsTitle',
  steps: [
    {
      target: AGENTS_TOUR.modeSwitch,
      entry: APP_TOUR.createMenu,
      entryLabel: 'tours.agentsModeEntry',
      title: 'tours.agentsModeTitle',
      description:
        'tours.agentsModeBody',
    },
    {
      target: AGENTS_TOUR.picker,
      // Auto has no picker; choosing Chat or Code shows it.
      entry: [AGENTS_TOUR.modeSwitch, APP_TOUR.createMenu],
      entryLabel: 'tours.agentsPickerEntry',
      title: 'tours.agentsPickerTitle',
      description:
        'tours.agentsPickerBody',
    },
    {
      target: AGENTS_TOUR.agentList,
      ...openRoster,
      title: 'tours.agentsChatTitle',
      description:
        'tours.agentsChatBody',
    },
    {
      target: AGENTS_TOUR.agentSetup,
      ...openRoster,
      title: 'tours.agentsCodingTitle',
      description:
        'tours.agentsCodingBody',
    },
    {
      target: AGENTS_TOUR.agentList,
      ...openRoster,
      title: 'tours.agentsShareTitle',
      description:
        'tours.agentsShareBody',
    },
    {
      target: APP_TOUR.createMenu,
      title: 'tours.agentsRoutineTitle',
      description:
        'tours.agentsRoutineBody',
    },
  ],
});

import { VIEW_SHELL_TOUR } from '@app/components/view-shell/tour';
import { defineTranslatedTour } from '@app/features/tours/core/view-tour';
import { defineTourTargets } from '@ui/components/Tour';

export const TASKS_TOUR = defineTourTargets('tasks', ['filter']);

export const tasksTour = defineTranslatedTour({
  id: 'tasks',
  title: 'tours.tasksTitle',
  connector: { kind: 'mcp', label: 'tours.tasksConnector', apps: ['linear'] },
  video: { youtubeId: 'gxJquVXRX5A', title: 'tours.tasksVideo', duration: '1:35' },
  steps: [
    {
      target: VIEW_SHELL_TOUR.aside,
      entry: VIEW_SHELL_TOUR.sidebarToggle,
      entryLabel: 'tours.tasksEntry',
      title: 'tours.tasksPlanTitle',
      description:
        'tours.tasksPlanBody',
    },
    {
      target: VIEW_SHELL_TOUR.main,
      title: 'tours.tasksOwnerTitle',
      description:
        'tours.tasksOwnerBody',
    },
    {
      target: TASKS_TOUR.filter,
      title: 'tours.tasksTagsTitle',
      description:
        'tours.tasksTagsBody',
    },
  ],
});

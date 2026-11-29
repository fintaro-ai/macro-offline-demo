import { VIEW_SHELL_TOUR } from '@app/components/view-shell/tour';
import { defineTranslatedTour } from '@app/features/tours/core/view-tour';
import { defineTourTargets } from '@ui/components/Tour';

export const HOME_TOUR = defineTourTargets('home', ['list', 'filter']);

export const homeTour = defineTranslatedTour({
  id: 'home',
  title: 'tours.homeTitle',
  video: {
    youtubeId: 'Fn5hdzXsQQ8',
    title: 'tours.homeVideo',
    duration: '4:45',
  },
  steps: [
    {
      target: HOME_TOUR.list,
      entry: VIEW_SHELL_TOUR.sidebarToggle,
      entryLabel: 'tours.homeEntry',
      title: 'tours.homeListTitle',
      description:
        'tours.homeListBody',
    },
    {
      target: HOME_TOUR.filter,
      entry: VIEW_SHELL_TOUR.sidebarToggle,
      entryLabel: 'tours.homeEntry',
      title: 'tours.homeFilterTitle',
      description:
        'tours.homeFilterBody',
    },
    {
      target: VIEW_SHELL_TOUR.main,
      title: 'tours.homeMainTitle',
      description:
        'tours.homeMainBody',
    },
  ],
});

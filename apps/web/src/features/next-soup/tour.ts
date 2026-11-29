import { VIEW_SHELL_TOUR } from '@app/components/view-shell/tour';
import { defineTranslatedTour } from '@app/features/tours/core/view-tour';
import { defineTourTargets } from '@ui/components/Tour';

/** Parts of the shared list view that tours can point at. */
export const SOUP_TOUR = defineTourTargets('soup', ['list']);

export const callsTour = defineTranslatedTour({
  id: 'calls',
  title: 'tours.callsTitle',
  video: { youtubeId: 'MMG00RA7kU0', title: 'tours.callsVideo', duration: '1:15' },
  steps: [
    {
      target: SOUP_TOUR.list,
      title: 'tours.callsListTitle',
      description:
        'tours.callsListBody',
    },
    {
      target: VIEW_SHELL_TOUR.main,
      title: 'tours.callsMainTitle',
      description:
        'tours.callsMainBody',
    },
    {
      target: VIEW_SHELL_TOUR.aside,
      entry: VIEW_SHELL_TOUR.sidebarToggle,
      entryLabel: 'tours.callsEntry',
      title: 'tours.callsAsideTitle',
      description:
        'tours.callsAsideBody',
    },
  ],
});

export const foldersTour = defineTranslatedTour({
  id: 'folders',
  title: 'tours.foldersTitle',
  steps: [
    {
      target: [VIEW_SHELL_TOUR.aside, SOUP_TOUR.list],
      title: 'tours.foldersHomeTitle',
      description:
        'tours.foldersHomeBody',
    },
    {
      target: VIEW_SHELL_TOUR.main,
      title: 'tours.foldersMainTitle',
      description:
        'tours.foldersMainBody',
    },
    {
      target: VIEW_SHELL_TOUR.topBar,
      title: 'tours.foldersSearchTitle',
      description:
        'tours.foldersSearchBody',
    },
  ],
});

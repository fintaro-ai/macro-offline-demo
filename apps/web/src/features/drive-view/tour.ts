import { VIEW_SHELL_TOUR } from '@app/components/view-shell/tour';
import { defineTranslatedTour } from '@app/features/tours/core/view-tour';

export const documentsTour = defineTranslatedTour({
  id: 'documents',
  title: 'tours.documentsTitle',
  connector: { kind: 'mcp', label: 'tours.documentsConnector', apps: ['notion'] },
  video: { youtubeId: 'V8wE8Hq5_qw', title: 'tours.documentsVideo', duration: '1:09' },
  steps: [
    {
      target: VIEW_SHELL_TOUR.aside,
      entry: VIEW_SHELL_TOUR.sidebarToggle,
      entryLabel: 'tours.documentsEntry',
      title: 'tours.documentsIdeasTitle',
      description:
        'tours.documentsIdeasBody',
    },
    {
      target: VIEW_SHELL_TOUR.main,
      title: 'tours.documentsContextTitle',
      description:
        'tours.documentsContextBody',
    },
    {
      target: VIEW_SHELL_TOUR.topBar,
      title: 'tours.documentsShareTitle',
      description:
        'tours.documentsShareBody',
    },
  ],
});

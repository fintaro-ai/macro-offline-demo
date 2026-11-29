import { VIEW_SHELL_TOUR } from '@app/components/view-shell/tour';
import { defineTranslatedTour } from '@app/features/tours/core/view-tour';
import { defineTourTargets } from '@ui/components/Tour';

export const COMPANIES_TOUR = defineTourTargets('companies', [
  'records',
  'create',
]);

export const companiesTour = defineTranslatedTour({
  id: 'companies',
  title: 'tours.companiesTitle',
  connector: {
    kind: 'mcp',
    label: 'tours.companiesConnector',
    apps: ['hubspot', 'attio'],
  },
  video: {
    youtubeId: '5d2K_NYs50k',
    title: 'tours.companiesVideo',
    duration: '2:33',
  },
  steps: [
    {
      target: COMPANIES_TOUR.records,
      entry: VIEW_SHELL_TOUR.sidebarToggle,
      entryLabel: 'tours.companiesEntry',
      title: 'tours.companiesRecordsTitle',
      description:
        'tours.companiesRecordsBody',
    },
    {
      target: VIEW_SHELL_TOUR.main,
      title: 'tours.companiesMainTitle',
      description:
        'tours.companiesMainBody',
    },
    {
      target: COMPANIES_TOUR.create,
      entry: VIEW_SHELL_TOUR.sidebarToggle,
      entryLabel: 'tours.companiesEntry',
      title: 'tours.companiesCreateTitle',
      description:
        'tours.companiesCreateBody',
    },
  ],
});

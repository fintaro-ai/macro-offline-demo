import { defineTranslatedTour } from '@app/features/tours/core/view-tour';
import { defineTourTargets } from '@ui/components/Tour';

export const EMAIL_TOUR = defineTourTargets('email', [
  'inbox',
  'signalNoise',
  'list',
  'search',
]);

export const emailTour = defineTranslatedTour({
  id: 'mail',
  title: 'tours.emailTitle',
  connector: { kind: 'email', label: 'tours.emailConnector' },
  video: { youtubeId: 'tnsxkywzTvY', title: 'tours.emailVideo', duration: '1:24' },
  steps: [
    {
      target: EMAIL_TOUR.signalNoise,
      entry: EMAIL_TOUR.inbox,
      entryLabel: 'tours.emailEntry',
      title: 'tours.emailSignalTitle',
      description:
        'tours.emailSignalBody',
    },
    {
      target: [EMAIL_TOUR.list, EMAIL_TOUR.search],
      title: 'tours.emailShortcutsTitle',
      description:
        'tours.emailShortcutsBody',
    },
  ],
});

import { VIEW_SHELL_TOUR } from '@app/components/view-shell/tour';
import { CHANNEL_TOUR } from '@app/features/channel/tour';
import { defineTranslatedTour } from '@app/features/tours/core/view-tour';
import { defineTourTargets } from '@ui/components/Tour';

export const CHANNELS_TOUR = defineTourTargets('channels', [
  'list',
  'create',
  'conversation',
]);

/** Steps inside a conversation wait on a row in the rail, or on the toggle
 * that shows the rail when the sidebar is collapsed. */
const openConversation = {
  entry: [CHANNELS_TOUR.conversation, VIEW_SHELL_TOUR.sidebarToggle],
  entryLabel: 'tours.channelsConversationEntry' as const,
  missingHint: 'tours.channelsConversationHint' as const,
};

export const channelsTour = defineTranslatedTour({
  id: 'channels',
  title: 'tours.channelsTitle',
  video: {
    youtubeId: '1gDOXUxHo0U',
    title: 'tours.channelsVideo',
    duration: '5:56',
  },
  steps: [
    {
      target: CHANNELS_TOUR.list,
      entry: VIEW_SHELL_TOUR.sidebarToggle,
      entryLabel: 'tours.channelsListEntry',
      title: 'tours.channelsListTitle',
      description:
        'tours.channelsListBody',
    },
    {
      target: CHANNELS_TOUR.create,
      entry: VIEW_SHELL_TOUR.sidebarToggle,
      entryLabel: 'tours.channelsListEntry',
      title: 'tours.channelsCreateTitle',
      description:
        'tours.channelsCreateBody',
    },
    {
      target: CHANNEL_TOUR.messages,
      ...openConversation,
      title: 'tours.channelsThreadTitle',
      description:
        'tours.channelsThreadBody',
    },
    {
      target: CHANNEL_TOUR.composer,
      ...openConversation,
      title: 'tours.channelsComposerTitle',
      description:
        'tours.channelsComposerBody',
    },
    {
      target: CHANNEL_TOUR.call,
      ...openConversation,
      title: 'tours.channelsCallTitle',
      description:
        'tours.channelsCallBody',
    },
  ],
});

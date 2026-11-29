import { VIEW_SHELL_TOUR } from '@app/components/view-shell/tour';
import { defineTranslatedTour } from '@app/features/tours/core/view-tour';
import { defineTourTargets } from '@ui/components/Tour';

export const CALENDAR_TOUR = defineTourTargets('calendar', [
  'sources',
  'availability',
  'upcoming',
  'period',
  'grid',
  'sidebarToggle',
]);

/**
 * Touch and preview headers have their own sidebar toggle; the desktop
 * workspace uses the shell's.
 */
const openSidebar = {
  entry: [CALENDAR_TOUR.sidebarToggle, VIEW_SHELL_TOUR.sidebarToggle],
  entryLabel: 'tours.calendarEntry' as const,
};

export const calendarTour = defineTranslatedTour({
  id: 'calendar',
  title: 'tours.calendarTitle',
  connector: { kind: 'email', label: 'tours.calendarConnector' },
  steps: [
    {
      // The Calendars list only appears with more than one calendar.
      target: [CALENDAR_TOUR.sources, VIEW_SHELL_TOUR.aside],
      ...openSidebar,
      missingHint: 'tours.calendarSourcesHint',
      title: 'tours.calendarSourcesTitle',
      description:
        'tours.calendarSourcesBody',
    },
    {
      // Copy availability needs a connected calendar.
      target: [CALENDAR_TOUR.availability, CALENDAR_TOUR.upcoming],
      ...openSidebar,
      missingHint: 'tours.calendarAvailabilityHint',
      title: 'tours.calendarAvailabilityTitle',
      description:
        'tours.calendarAvailabilityBody',
    },
    {
      target: CALENDAR_TOUR.period,
      title: 'tours.calendarPeriodTitle',
      description:
        'tours.calendarPeriodBody',
    },
    {
      target: CALENDAR_TOUR.grid,
      title: 'tours.calendarGridTitle',
      description:
        'tours.calendarGridBody',
    },
  ],
});

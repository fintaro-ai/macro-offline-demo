/**
 * Seeds the calendar, scheduling, people directory and CRM worlds
 * (`seed/calendar-contacts-crm/*`), in one deterministic pass per locale.
 */
import { seedCalendar } from './calendar-contacts-crm/calendar';
import { registerSeed } from './registry';

registerSeed(
  'calendar-contacts-crm',
  (world, ctx) => {
    seedCalendar(world, ctx);
  },
  { version: 1 }
);

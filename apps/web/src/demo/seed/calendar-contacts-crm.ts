/**
 * Seeds the calendar, scheduling, people directory and CRM worlds
 * (`seed/calendar-contacts-crm/*`), in one deterministic pass per locale.
 */
import { seedCalendar } from './calendar-contacts-crm/calendar';
import { seedCrm } from './calendar-contacts-crm/crm';
import { seedScheduling } from './calendar-contacts-crm/scheduling';
import { registerSeed } from './registry';

registerSeed(
  'calendar-contacts-crm',
  (world, ctx) => {
    seedCalendar(world, ctx);
    seedScheduling(world, ctx);
    seedCrm(world, ctx);
  },
  { version: 5 }
);

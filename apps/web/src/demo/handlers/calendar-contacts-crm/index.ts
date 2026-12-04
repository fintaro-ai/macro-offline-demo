/**
 * Calendar, scheduling, the people directory and the CRM of the demo
 * (Alpenblick Software GmbH): REST routes, GraphQL resolvers, Soup entities
 * and realtime nudges. Seeds live in `seed/calendar-contacts-crm/`.
 */
import './calendar/routes';
import './calendar/setup';
import './crm';
// Booking links and their public pages, the people directory, pipelines and
// CRM settings, and calendar events in Soup (search, mentions).
import './scheduling/routes';
import './contacts/directory';
import './crm/pipelines';
import './crm/settings';
import './crm/properties';
import './calendar/soup';

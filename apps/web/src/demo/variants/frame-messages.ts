/**
 * The messages between a variant's page and its live frames. Free of app
 * modules, so both sides can import it.
 */

/** Page → frame: `{ type, path }`, open this route in place. */
export const VARIANT_ROUTE = 'macro:demo-variant-route';

/** Frame → page: `{ type, path }`, the route the frame shows now. */
export const VARIANT_LOCATION = 'macro:demo-variant-location';

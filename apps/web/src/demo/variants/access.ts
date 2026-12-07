/**
 * Whether this page may show UI kit variants: only demo builds opened with
 * `?demo-tools`, and only while the demo settings show the `demo-variants`
 * part. Read it in a reactive scope.
 */
import { DEMO_MODE } from '../mode';
import { demoShows } from '../settings/access';
import { DEMO_TOOLS } from '../tools';

export function variantsAvailable(): boolean {
  return DEMO_MODE && DEMO_TOOLS && demoShows('demo-variants');
}

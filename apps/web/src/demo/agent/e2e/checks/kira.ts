/** The check of the Kira world's show (`--brand=kira --chapters=kira-tag`). */
import { ids } from '../../../store/ids';
import { type ChapterCheck, type CheckGroup, route } from '../check';

/** Where the last screen of the show leaves the visitor. */
const LAST_ROUTE = /^\/agents(\/|$)/;
const START_ROUTE = `/task/${ids.uuid('tpd:task:steinbauer-start')}`;

const chapters: Record<string, ChapterCheck> = {
  'kira-tag': async (page) => {
    if (await page.locator('[data-demo-show-layer]').isVisible()) {
      return 'the show is still on the page';
    }
    if (!LAST_ROUTE.test(route(page))) return `the route is ${route(page)}`;
    // Its last act ticked an item of the start's checklist, and the show's end
    // took that back with everything else.
    await page.evaluate((path) => {
      location.hash = `#${path}`;
    }, START_ROUTE);
    const branches = page
      .getByRole('checkbox', { name: /Filialliste|Branch list/ })
      .first();
    await branches.waitFor({ timeout: 30_000 });
    return (await branches.isChecked())
      ? 'the branch list is still ticked off'
      : undefined;
  },
};

export const checks: CheckGroup = { chapters };

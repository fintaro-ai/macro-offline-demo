/**
 * The checks of the group "kommunikation": the chapters e-mail, kanaele,
 * kalender and ki-assistent, and the commands that reply to mail, post in a
 * channel, create an event and ask the AI.
 */
import {
  type ChapterCheck,
  type CheckGroup,
  route,
} from '../check';

const chapters: Record<string, ChapterCheck> = {
  // The chapter ends under Sent, with the thread it answered.
  'e-mail': async (page, locale) => {
    if (!route(page).startsWith('/mail')) return `the route is ${route(page)}`;
    const subject = /Angebot AB-2026-118|Proposal AB-2026-118/;
    const shown = await page
      .locator('[role="grid"]')
      .getByText(subject)
      .first()
      .isVisible()
      .catch(() => false);
    return shown ? undefined : `the thread is not listed (${locale})`;
  },
};

export const checks: CheckGroup = { chapters };

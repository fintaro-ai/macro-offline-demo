/**
 * The item a chapter opens when the demo world has it: the #vertrieb channel,
 * the email from Donautal. Found by name among the entities the domains make
 * visible to Soup (`registerSoupEntity`), so the guide needs no domain's
 * tables; a world without the item keeps the chapter's own view.
 */
import { soupEntityMapper } from '../graphql/soup/entities';
import { getDemoStore } from '../store/current';
import type { GuideChapter, GuideFocus } from './chapters';

const ENTITY_TYPES: Record<GuideFocus['kind'], string> = {
  channel: 'CHANNEL',
  document: 'DOCUMENT',
  email: 'EMAIL_THREAD',
  company: 'CRM_COMPANY',
};

function entityRoute(
  kind: GuideFocus['kind'],
  id: string,
  fileType: unknown
): string | undefined {
  const encoded = encodeURIComponent(id);
  if (kind === 'channel') return `/channels/${encoded}`;
  if (kind === 'email') return `/mail/${encoded}`;
  if (kind === 'company') return `/companies/company/${encoded}`;
  return fileType === 'md' ? `/md/${encoded}` : undefined;
}

/** The route of the chapter's item, or undefined to use the chapter's view. */
export function focusRoute(focus: GuideFocus): string | undefined {
  try {
    const store = getDemoStore();
    const { signedIn, userId } = store.session;
    const mapper = soupEntityMapper(ENTITY_TYPES[focus.kind]);
    if (!signedIn || !userId || !mapper) return undefined;
    const entities = mapper.list({
      store,
      viewerId: userId,
      locale: store.locale,
      now: new Date(),
      operationName: 'DemoGuideFocus',
    });
    const found = entities.find(
      (entity) =>
        !entity.deletedAt &&
        typeof entity.name === 'string' &&
        focus.name.test(entity.name)
    );
    return found
      ? entityRoute(focus.kind, found.id, found.fileType)
      : undefined;
  } catch (error) {
    console.warn('[demo] the guide could not look up its item', error);
    return undefined;
  }
}

/** Where „Zeigen“ goes for a chapter. */
export function chapterRoute(chapter: GuideChapter): string {
  return (chapter.focus && focusRoute(chapter.focus)) ?? chapter.route;
}

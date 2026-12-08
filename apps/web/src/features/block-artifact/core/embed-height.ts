/**
 * How tall an artifact shown in a conversation or a document is. It fits the
 * page's content, as reported by the page, within bounds; until the page
 * reports it, it takes a default height.
 */

/** The page's height before it reports its content's. */
export const EMBED_DEFAULT_HEIGHT = 320;
export const EMBED_MIN_HEIGHT = 48;
/** Taller content scrolls inside the embed. */
export const EMBED_MAX_HEIGHT = 1600;
/**
 * An artifact in an agent conversation stays shorter than a screen, so the
 * conversation around it can still be read and scrolled past it.
 */
export const CHAT_MAX_HEIGHT = 640;

/**
 * The embed's height for the page's reported content height, up to `max`
 * (taller content scrolls inside the page).
 */
export function fitEmbedHeight(
  contentHeight: number | undefined,
  max: number = EMBED_MAX_HEIGHT
): number {
  if (contentHeight === undefined || !Number.isFinite(contentHeight)) {
    return Math.min(max, EMBED_DEFAULT_HEIGHT);
  }
  const height = Math.ceil(contentHeight);
  return Math.min(max, Math.max(EMBED_MIN_HEIGHT, height));
}

/**
 * The deck the slides scene starts from: the first slide of a shipped sample
 * presentation, with its theme, fonts and layouts, and nothing after it. It
 * is made in the page when the file is first read (the real presentation
 * engine opens the sample and drops the other slides), so the demo ships no
 * extra file for it.
 */
import {
  assetBlob,
  registerAssetGenerator,
} from '../../../handlers/documents-editors/files/assets';

/** The asset key of the scene's file (its id is `ids.uuid('doc:' + key)`). */
export const SLIDES_DECK_KEY = 'live-edit-slides-deck';

const SAMPLE_KEY = 'investor-update-q4';
const PPTX_MIME =
  'application/vnd.openxmlformats-officedocument.presentationml.presentation';

registerAssetGenerator(SLIDES_DECK_KEY, async (locale) => {
  const sample = await assetBlob(SAMPLE_KEY, locale, PPTX_MIME);
  if (!sample)
    throw new Error(`live slides: the sample "${SAMPLE_KEY}" is missing`);
  const engine = await import('@core/pptx-engine/client');
  const key = `live-slides-base-${locale}-${Date.now().toString(36)}`;
  await engine.openPresentation(key, await sample.arrayBuffer());
  try {
    const outline = await engine.getOutline(key);
    const rest = outline.slides
      .slice(1)
      .map((slide) => ({ op: 'deleteSlide' as const, slide: slide.id }));
    if (rest.length > 0) await engine.applyEdits(key, rest);
    const bytes = await engine.savePresentation(key);
    return new Blob([bytes as BlobPart], { type: PPTX_MIME });
  } finally {
    engine.closePresentation(key);
  }
});

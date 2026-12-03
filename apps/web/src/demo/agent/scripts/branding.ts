/**
 * Chapter "Branding": the Branding Studio, another brand over the whole app,
 * the contrast check, and back to the brand the visitor had. The reference
 * for chapters that change a setting and restore it.
 */
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
  click,
  moveTo,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byRole, byText } from '../core/target';
import { recap } from '../fx/steps';
import { openArea } from './areas';

const STUDIO = 'branding-studio';

/** A regular expression source that matches `text` literally. */
function literal(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Applies a kit with the studio's own button. The active kit has no such
 * button, so a kit that is already applied is left as it is.
 */
export function applyBrandSteps(
  context: ScriptContext,
  kitName: string
): AgentStep[] {
  const { t } = context;
  const apply = byRole(
    'button',
    t('brandingStudio.applyBrand', { name: kitName })
  );
  const [before = '', after = ''] = t('brandingStudio.applyBrand', {
    name: '\u0000',
  }).split('\u0000');
  const anyApply = byRole(
    'button',
    new RegExp(`^${literal(before)}.+${literal(after)}$`)
  );
  const gallery = byRole('button', t('brandingStudio.sectionGallery'));

  return [
    // On desktop the kits are in the gallery section; a phone lists them at once.
    click(gallery, {
      label: 'open the gallery',
      when: (screen) => !screen.find(anyApply) && Boolean(screen.find(gallery)),
    }),
    waitFor({ target: anyApply }),
    click(apply, {
      label: `apply ${kitName}`,
      when: (screen) => Boolean(screen.find(apply)),
    }),
    waitFor({ gone: apply }),
  ];
}

function contrastSteps(context: ScriptContext): AgentStep[] {
  const { t } = context;
  if (context.touch) {
    return [moveTo(byText(t('brandingStudio.phoneContrast')))];
  }
  return [
    click(byRole('button', t('brandingStudio.sectionContrast'))),
    moveTo(byRole('heading', t('brandingStudio.sectionContrast'))),
  ];
}

function build(context: ScriptContext): AgentScene[] {
  const { t, brands } = context;
  const original = brands.kits.find((kit) => kit.id === brands.activeId);
  const other = brands.kits.find(
    (kit) => kit.featured && kit.id !== brands.activeId
  );
  if (!original || !other) return [];

  return [
    scene('open', t('demo.agentBrandSceneOpen'), [
      say(t('demo.agentBrandOpen')),
      ...openArea(context, STUDIO),
      say(t('demo.agentBrandStudio', { name: original.name })),
    ]),
    scene('switch', t('demo.agentBrandSceneSwitch'), [
      ...openArea(context, STUDIO),
      say(t('demo.agentBrandSwitch', { name: other.name })),
      ...applyBrandSteps(context, other.name),
      recap(t('demo.agentBrandRecapSwitched', { name: other.name })),
      say(t('demo.agentBrandSwitched')),
    ]),
    scene('contrast', t('demo.agentBrandSceneContrast'), [
      ...openArea(context, STUDIO),
      say(t('demo.agentBrandContrastOpen')),
      ...contrastSteps(context),
      recap(t('demo.agentBrandRecapContrast')),
      say(t('demo.agentBrandContrast')),
    ]),
    scene('restore', t('demo.agentBrandSceneRestore'), [
      ...openArea(context, STUDIO),
      say(t('demo.agentBrandRestore', { name: original.name })),
      ...applyBrandSteps(context, original.name),
      recap(t('demo.agentBrandRecapRestored', { name: original.name })),
      say(t('demo.agentBrandDone')),
    ]),
  ];
}

export const BRANDING_CHAPTER: AgentChapter = {
  id: 'branding',
  titleKey: 'demo.agentChapterBrandTitle',
  summaryKey: 'demo.agentChapterBrandSummary',
  touch: true,
  names: ['branding', 'marke*', 'brand*'],
  build,
};

/**
 * Chapter "Demo anpassen": what a presenter can set in the demo controls
 * and hand on in one link. The brand, a preset of what the demo shows, single
 * parts, and the link for the next visitor with its start, language, page
 * and live agent (`settings/link-card.tsx`). Like "Demo-Welt wechseln", it
 * points at each control and changes nothing: the visitor's choice stays.
 */
import {
  type AgentChapter,
  type AgentScene,
  type CallContext,
  click,
  moveTo,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byData } from '../core/target';
import { demoControls } from './demo-welt';

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const panel = demoControls(context);
  const brand = byData('demo-panel-brand');
  const preset = byData('demo-settings-preset');
  const partsToggle = byData('demo-settings-toggle');
  const firstPart = byData('demo-settings-part', 'mail');
  const partsClosed = (screen: CallContext) => !screen.find(firstPart);
  const linkCard = byData('demo-link-card');
  const linkToggle = byData('demo-link-toggle');
  const linkStart = byData('demo-link', 'start');
  const linkBrand = byData('demo-link', 'brand');
  const linkAgent = byData('demo-link', 'agent');
  const copy = byData('demo-settings-copy');

  return [
    scene('brand', t('demo.agentTailorSceneBrand'), [
      say(t('demo.agentTailorIntro')),
      ...panel.open,
      moveTo(brand),
      say(t('demo.agentTailorBrand')),
    ]),
    scene('parts', t('demo.agentTailorSceneParts'), [
      ...panel.open,
      moveTo(preset),
      say(t('demo.agentTailorPreset')),
      click(partsToggle, { label: 'show the single parts', when: partsClosed }),
      waitFor({ target: firstPart }),
      moveTo(firstPart),
      say(t('demo.agentTailorParts')),
    ]),
    scene('link', t('demo.agentTailorSceneLink'), [
      ...panel.open,
      waitFor({ target: linkCard }),
      click(linkToggle, {
        label: 'show the link options',
        when: (screen) => !screen.find(linkStart),
      }),
      waitFor({ target: linkStart }),
      moveTo(linkStart),
      say(t('demo.agentTailorLinkStart')),
      moveTo(linkBrand),
      say(t('demo.agentTailorLinkBrand')),
      moveTo(linkAgent),
      say(t('demo.agentTailorLinkAgent')),
      moveTo(copy, { callout: t('demo.agentCalloutTailorCopy') }),
      say(t('demo.agentTailorDone')),
    ]),
  ];
}

export const TAILOR_CHAPTER: AgentChapter = {
  id: 'demo-anpassen',
  titleKey: 'demo.agentChapterTailorTitle',
  summaryKey: 'demo.agentChapterTailorSummary',
  touch: true,
  names: [
    'demo anpassen',
    'tailor the demo',
    'demo einstellungen',
    'demo settings',
    'link',
    'einstellen',
  ],
  build,
};

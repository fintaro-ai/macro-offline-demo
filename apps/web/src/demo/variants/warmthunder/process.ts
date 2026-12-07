/**
 * The business process the desktop's assistant offers: one customer's way
 * through Macro, from the booking to the signed contract. Each step opens
 * the Macro screen where it happens in the live window that fits it, so the
 * whole process is played in the real app (the same screens as the main
 * demo and its live agent), only arranged on Warmthunder's desktop. Plain
 * data, no UI.
 */
import type { TranslationKey } from '@app/lib/i18n';
import type { IconName } from './icons';

export type WtProcessStep = {
  id: 'book' | 'write' | 'offer' | 'contract';
  /** The live window (`catalog.ts`) the step opens in. */
  windowId: string;
  /** The Macro route it opens there. */
  route: string;
  icon: IconName;
  labelKey: TranslationKey;
  hintKey: TranslationKey;
  /** Words that find it in the command bar, in German and English. */
  keywords: readonly string[];
};

export const PROCESS_STEPS: readonly WtProcessStep[] = [
  {
    id: 'book',
    windowId: 'calendar',
    route: '/scheduling',
    icon: 'calendar',
    labelKey: 'demoVariants.wtProcessBook',
    hintKey: 'demoVariants.wtProcessBookHint',
    keywords: ['buchen', 'booking', 'book', 'termin', 'appointment'],
  },
  {
    id: 'write',
    windowId: 'mail',
    route: '/mail',
    icon: 'mail',
    labelKey: 'demoVariants.wtProcessWrite',
    hintKey: 'demoVariants.wtProcessWriteHint',
    keywords: ['schreiben', 'write', 'mail', 'unternehmen', 'company'],
  },
  {
    id: 'offer',
    windowId: 'documents',
    route: '/drive',
    icon: 'document',
    labelKey: 'demoVariants.wtProcessOffer',
    hintKey: 'demoVariants.wtProcessOfferHint',
    keywords: ['angebot', 'offer', 'quote', 'vorlage', 'template'],
  },
  {
    id: 'contract',
    windowId: 'documents',
    route: '/contracts',
    icon: 'shield',
    labelKey: 'demoVariants.wtProcessContract',
    hintKey: 'demoVariants.wtProcessContractHint',
    keywords: ['vertrag', 'contract', 'signatur', 'signature', 'unterschrift'],
  },
];

/** The steps whose screens this demo shows (a hidden part drops its step). */
export function shownProcessSteps(
  routeShown: (route: string) => boolean
): WtProcessStep[] {
  return PROCESS_STEPS.filter((step) => routeShown(step.route));
}

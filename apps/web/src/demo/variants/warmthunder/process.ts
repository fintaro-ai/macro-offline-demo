/**
 * The business process the kit's assistant offers: one customer's way
 * through Macro, from the booking to the signed contract. Each step opens
 * the Macro module where it happens as Warmthunder's tab and the step's
 * route in the live frame, so the whole process is played in the real app
 * (the same screens as the main demo and its live agent). Plain data, no
 * UI.
 */
import type { TranslationKey } from '@app/lib/i18n';
import type { IconName } from './icons';

export type WtProcessStep = {
  id: 'book' | 'write' | 'offer' | 'contract';
  /** The Macro module (its nav id) whose tab the step opens. */
  tabId: string;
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
    tabId: 'booking-links',
    route: '/scheduling',
    icon: 'calendar',
    labelKey: 'demoVariants.wtProcessBook',
    hintKey: 'demoVariants.wtProcessBookHint',
    keywords: ['buchen', 'booking', 'book', 'termin', 'appointment'],
  },
  {
    id: 'write',
    tabId: 'mail',
    route: '/mail',
    icon: 'mail',
    labelKey: 'demoVariants.wtProcessWrite',
    hintKey: 'demoVariants.wtProcessWriteHint',
    keywords: ['schreiben', 'write', 'mail', 'unternehmen', 'company'],
  },
  {
    id: 'offer',
    tabId: 'documents',
    route: '/drive',
    icon: 'document',
    labelKey: 'demoVariants.wtProcessOffer',
    hintKey: 'demoVariants.wtProcessOfferHint',
    keywords: ['angebot', 'offer', 'quote', 'vorlage', 'template'],
  },
  {
    id: 'contract',
    tabId: 'contracts',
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

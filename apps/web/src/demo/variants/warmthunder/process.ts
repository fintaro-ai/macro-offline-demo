/**
 * The business process Warmthunder's assistant offers: one customer's way
 * through Macro, from the booking to the signed contract. Each step opens
 * the Macro module where it happens (its window on the desktop, its tab in
 * the tab layout) at the step's route in the live frame, so the whole
 * process is played in the real app (the same screens as the main demo and
 * its live agent). Plain data; the progress and the play-through are the
 * kit's (`../kit/process.ts`).
 */
import { type KitProcessStep, shownSteps } from '../kit/process';
import type { IconName } from './icons';

export type WtProcessStep = KitProcessStep<IconName> & {
  id: 'book' | 'write' | 'offer' | 'contract';
};

export const PROCESS_STEPS: readonly WtProcessStep[] = [
  {
    id: 'book',
    module: 'booking-links',
    route: '/scheduling',
    icon: 'calendar',
    labelKey: 'demoVariants.wtProcessBook',
    hintKey: 'demoVariants.wtProcessBookHint',
    keywords: ['buchen', 'booking', 'book', 'termin', 'appointment'],
  },
  {
    id: 'write',
    module: 'mail',
    route: '/mail',
    icon: 'mail',
    labelKey: 'demoVariants.wtProcessWrite',
    hintKey: 'demoVariants.wtProcessWriteHint',
    keywords: ['schreiben', 'write', 'mail', 'unternehmen', 'company'],
  },
  {
    id: 'offer',
    module: 'documents',
    route: '/drive',
    icon: 'document',
    labelKey: 'demoVariants.wtProcessOffer',
    hintKey: 'demoVariants.wtProcessOfferHint',
    keywords: ['angebot', 'offer', 'quote', 'vorlage', 'template'],
  },
  {
    id: 'contract',
    module: 'contracts',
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
  return shownSteps(PROCESS_STEPS, routeShown);
}

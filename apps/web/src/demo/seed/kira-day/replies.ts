/**
 * The words around the day's prepared replies, by the thread's key in the
 * mail seed: each in another tone, in the form of address its thread uses,
 * and what the customer writes back.
 */
import type { ReplyCopy } from '../../handlers/email/draft-reply-text';
import type { DemoLocale } from '../../store/types';
import type { DemoText } from '../world';
import { DAY_CUSTOMER_MAIL } from './assistant';

export type DayReply = {
  tones: Record<DemoLocale, Record<'shorter' | 'warmer', ReplyCopy>>;
  answer: DemoText;
};

export const DAY_REPLIES = {
  [DAY_CUSTOMER_MAIL]: {
    tones: {
      de: {
        shorter: {
          opening: 'kurz zu deinen Fragen:',
          closing: '',
          signOff: 'Liebe Grüße',
        },
        warmer: {
          opening:
            'vielen Dank für deine freundliche Nachricht und das nette Gespräch. Sehr gern beantworte ich deine Fragen:',
          closing:
            'Ich freue mich auf die nächsten Schritte mit dir. Wenn noch etwas unklar ist, ruf mich gern an.',
          signOff: 'Herzliche Grüße',
        },
      },
      en: {
        shorter: {
          opening: 'Briefly, on your questions:',
          closing: '',
          signOff: 'Best regards',
        },
        warmer: {
          opening:
            'Thank you so much for your kind message and the nice conversation. I am very happy to answer your questions:',
          closing:
            'I am looking forward to the next steps with you. If anything is still unclear, please call me at any time.',
          signOff: 'Warm regards',
        },
      },
    },
    // Fits whatever the reply says about the start.
    answer: {
      de: 'Hallo Lena,\n\ndanke für die schnelle Antwort. Ich rufe dich heute noch an, dann klären wir den Rest.\n\nLiebe Grüße\nMonika',
      en: 'Hi Lena,\n\nthank you for the quick answer. I will call you later today, then we can settle the rest.\n\nBest wishes\nMonika',
    },
  },
  'nordlicht-demo': {
    tones: {
      de: {
        shorter: {
          opening: 'kurz zu Ihren Fragen:',
          closing: '',
          signOff: 'Beste Grüße',
        },
        warmer: {
          opening:
            'vielen Dank für Ihre freundliche Nachricht. Sehr gern beantworte ich Ihre Fragen:',
          closing: 'Wenn noch etwas unklar ist, melden Sie sich gern.',
          signOff: 'Herzliche Grüße',
        },
      },
      en: {
        shorter: {
          opening: 'Briefly, on your questions:',
          closing: '',
          signOff: 'Best regards',
        },
        warmer: {
          opening:
            'Thank you so much for your kind message. I am very happy to answer your questions:',
          closing: 'If anything is still unclear, please let me know.',
          signOff: 'Warm regards',
        },
      },
    },
    answer: {
      de: 'Guten Tag,\n\ndanke für die schnelle Antwort, das hilft uns weiter. Bis Dienstag!\n\nFreundliche Grüße\nInsa Carstens',
      en: 'Hello,\n\nthank you for the quick answer, that helps us. See you on Tuesday!\n\nKind regards\nInsa Carstens',
    },
  },
} satisfies Record<string, DayReply>;

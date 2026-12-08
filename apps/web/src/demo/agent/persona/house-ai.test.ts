/**
 * The house AI per kit and the agent texts that name it: Kira under the Kira
 * kits, Fintaro under the Fintaro kits and as the live agent elsewhere, and
 * every title, scene and example written with `{{name}}`, so no text says
 * "Fintaro" under Kira, in German or English.
 *
 *   bunx vitest run --project demo src/demo/agent/persona
 */
import de from '@app/lib/i18n/locales/de';
import en from '@app/lib/i18n/locales/en';
import { describe, expect, it } from 'vitest';
import { PRESET_GROUPS } from '../../studio/presets';
import {
  FINTARO_KIT_IDS,
  FINTARO_PERSONA,
  housePersonaForKit,
  KIRA_KIT_IDS,
  KIRA_PERSONA,
  MACRO_PERSONA,
  personaById,
  personaForKit,
  personaParams,
} from './persona';

type Messages = Record<string, unknown>;

const DEMO = { en: en.demo as Messages, de: de.demo as Messages };

/** The agent's own texts: the persona's, the tour's and the commands'. */
function agentTexts(messages: Messages): [string, string][] {
  return Object.entries(messages).flatMap(([key, value]) => {
    if (!/^(fintaro|agent)/.test(key)) return [];
    const texts =
      typeof value === 'string'
        ? [value]
        : Object.values(value as Record<string, string>);
    return texts.map((text) => [key, text] as [string, string]);
  });
}

function render(text: string, name: string): string {
  return text.replaceAll('{{name}}', name);
}

/** Titles, scenes and examples that name the persona. */
const NAMED_KEYS = [
  'fintaroChapterOfferTitle',
  'fintaroChapterMailTitle',
  'fintaroChapterBookTitle',
  'fintaroOfferSceneMeet',
  'fintaroOfferSceneWrite',
  'fintaroMailSceneRepeat',
  'fintaroBookSceneBook',
  'fintaroCommandIntroduce',
  'fintaroCommandTrain',
  'fintaroCommandOffer',
  'fintaroCommandInbox',
  'fintaroCommandBooking',
  'fintaroExampleTrain',
  'fintaroExampleReplay',
  'fintaroExampleOffer',
  'fintaroExampleInbox',
  'fintaroExampleBooking',
  'fintaroReplyIntroduce',
];

describe('the house AI of a kit', () => {
  it('is Kira under every Kira Secure Suite kit, declared an AI', () => {
    expect([...KIRA_KIT_IDS]).toEqual([...PRESET_GROUPS.kira]);
    for (const kitId of KIRA_KIT_IDS) {
      expect(housePersonaForKit(kitId)).toBe(KIRA_PERSONA);
      expect(personaForKit(kitId)).toBe(KIRA_PERSONA);
    }
    expect(KIRA_PERSONA.declaredAi).toBe(true);
    expect(KIRA_PERSONA.name).toBe('Kira');
  });

  it('is Fintaro under the Fintaro kits', () => {
    for (const kitId of FINTARO_KIT_IDS) {
      expect(PRESET_GROUPS.brands).toContain(kitId);
      expect(housePersonaForKit(kitId)).toBe(FINTARO_PERSONA);
    }
  });

  it('is none under Original Macro, where the live agent is Macro’s own', () => {
    for (const kitId of [undefined, 'macro', 'original-macro', 'servas']) {
      expect(housePersonaForKit(kitId)).toBeUndefined();
      expect(personaForKit(kitId)).toBe(MACRO_PERSONA);
    }
  });

  it('is found again by the id its account carries', () => {
    expect(personaById('kira')).toBe(KIRA_PERSONA);
    expect(personaById('fintaro')).toBe(FINTARO_PERSONA);
    expect(personaById('nobody')).toBeUndefined();
  });
});

describe('the agent texts', () => {
  it.each(['en', 'de'] as const)(
    'name the persona through {{name}} in %s',
    (locale) => {
      for (const key of NAMED_KEYS) {
        const text = DEMO[locale][key];
        expect(typeof text, key).toBe('string');
        expect(text, key).toContain('{{name}}');
        expect(render(text as string, 'Kira'), key).toContain('Kira');
      }
    }
  );

  it.each(['en', 'de'] as const)(
    'never say Fintaro under Kira in %s',
    (locale) => {
      const leftover = agentTexts(DEMO[locale])
        .map(([key, text]) => [key, render(text, KIRA_PERSONA.name)])
        .filter(([, text]) => text.includes('Fintaro'));
      expect(leftover).toEqual([]);
    }
  );

  it('calls the AI neither a male intern nor by pronoun in German', () => {
    const gendered = agentTexts(DEMO.de).filter(([key, text]) =>
      key.startsWith('fintaro')
        ? /Praktikant|\bseine[mn]?\b|\bihm\b|\bliest er\b|\bEr\b/.test(text)
        : false
    );
    expect(gendered).toEqual([]);
    expect(DEMO.de.fintaroRole).toBe('KI in Ausbildung');
  });

  it('gives every title the persona name', () => {
    expect(personaParams(KIRA_PERSONA)).toEqual({ name: 'Kira' });
  });
});

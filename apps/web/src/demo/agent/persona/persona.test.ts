import { describe, expect, it } from 'vitest';
import {
  type AgentPersona,
  avatarLetter,
  FINTARO_KIT_IDS,
  FINTARO_PERSONA,
  housePersonaForKit,
  KIRA_KIT_IDS,
  KIRA_PERSONA,
  MACRO_PERSONA,
  personaById,
  personaForKit,
  personaPhrase,
  registerPersona,
  resolveTone,
} from './persona';

const translate = (key: string, params?: Record<string, string | number>) =>
  `${key}|${params?.name ?? ''}`;

describe('the persona', () => {
  it('is an openly declared AI named Fintaro', () => {
    expect(FINTARO_PERSONA.name).toBe('Fintaro');
    expect(FINTARO_PERSONA.declaredAi).toBe(true);
    expect(FINTARO_PERSONA.roleKey).toBe('demo.fintaroRole');
  });

  it('is Macro under Original Macro and every kit without its own', () => {
    expect(personaForKit('unknown-kit')).toBe(MACRO_PERSONA);
    expect(personaForKit(undefined)).toBe(MACRO_PERSONA);
    expect(MACRO_PERSONA.name).toBe('Macro');
    expect(MACRO_PERSONA.declaredAi).toBe(true);
    expect(personaForKit('fintaro-workspace')).toBe(FINTARO_PERSONA);
    expect(personaForKit('fintaro-finance')).toBe(FINTARO_PERSONA);
    expect(personaById('macro-ai')).toBe(MACRO_PERSONA);
  });

  it('brings Kira under every Kira kit and Fintaro under every Fintaro kit', () => {
    for (const kitId of KIRA_KIT_IDS) {
      expect(housePersonaForKit(kitId)?.name).toBe('Kira');
    }
    for (const kitId of FINTARO_KIT_IDS) {
      expect(housePersonaForKit(kitId)?.name).toBe('Fintaro');
    }
    expect(KIRA_PERSONA.name).not.toContain('Fintaro');
    expect(FINTARO_PERSONA.name).not.toContain('Kira');
  });

  it('brings no house AI under Original Macro or the other kits', () => {
    expect(housePersonaForKit(undefined)).toBeUndefined();
    expect(housePersonaForKit('macro-website')).toBeUndefined();
    expect(housePersonaForKit('alpenblick')).toBeUndefined();
  });

  it('can be replaced per kit', () => {
    const other: AgentPersona = {
      id: 'other',
      name: 'Berta',
      declaredAi: true,
      roleKey: 'demo.fintaroRole',
      avatar: { kind: 'monogram', letter: 'x' },
    };
    registerPersona('persona-test-kit', other);
    expect(personaForKit('persona-test-kit')).toBe(other);
    expect(avatarLetter(other)).toBe('X');
  });

  it('takes the avatar letter from the name when none is given', () => {
    expect(avatarLetter(FINTARO_PERSONA)).toBe('F');
  });

  it('speaks with its own tone, else the kit tone, else none', () => {
    const plain: AgentPersona = { ...FINTARO_PERSONA, tone: undefined };
    const kit = { id: 'k', voice: { tone: { en: 'dry', de: 'trocken' } } };
    expect(resolveTone(FINTARO_PERSONA, kit, 'de')).toContain('freundlich');
    expect(resolveTone(plain, kit, 'de')).toBe('trocken');
    expect(resolveTone(plain, kit, 'en')).toBe('dry');
    expect(resolveTone(plain, undefined, 'en')).toBeUndefined();
  });

  it('says a default line through the translator with its name', () => {
    expect(personaPhrase(FINTARO_PERSONA, 'greeting', 'de', translate)).toBe(
      'demo.fintaroPhraseGreeting|Fintaro'
    );
  });

  it('prefers its own wording in the interface language', () => {
    const own: AgentPersona = {
      ...FINTARO_PERSONA,
      name: 'Berta',
      phrases: {
        done: { de: '{{name}} ist fertig.', en: '{{name}} is done.' },
      },
    };
    expect(personaPhrase(own, 'done', 'de', translate)).toBe(
      'Berta ist fertig.'
    );
    expect(personaPhrase(own, 'done', 'en', translate)).toBe('Berta is done.');
    expect(personaPhrase(own, 'stuck', 'en', translate)).toBe(
      'demo.fintaroPhraseStuck|Berta'
    );
  });
});

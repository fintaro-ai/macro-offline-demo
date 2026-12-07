import { describe, expect, it } from 'vitest';
import { PRESET_GROUPS } from '../../studio/presets';
import {
  type AgentPersona,
  avatarLetter,
  FINTARO_PERSONA,
  KIRA_KIT_IDS,
  KIRA_PERSONA,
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

  it('is the default of every brand kit and can be replaced per kit', () => {
    expect(personaForKit('unknown-kit')).toBe(FINTARO_PERSONA);
    expect(personaForKit(undefined)).toBe(FINTARO_PERSONA);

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

  it('is Kira under every Kira Secure Suite kit, an AI as well', () => {
    expect([...KIRA_KIT_IDS]).toEqual([...PRESET_GROUPS.kira]);
    for (const kitId of KIRA_KIT_IDS) {
      expect(personaForKit(kitId)).toBe(KIRA_PERSONA);
    }
    expect(KIRA_PERSONA.declaredAi).toBe(true);
    expect(personaForKit('fintaro-workspace')).toBe(FINTARO_PERSONA);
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

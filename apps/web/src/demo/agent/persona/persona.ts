/**
 * Who the live agent is. A persona is data: a name, an avatar, a tone and
 * optional wording, so another brand reuses the agent by registering its own
 * (`registerPersona`) or by letting the Branding Studio kit speak for it
 * (`resolveTone`). Pure: no DOM, no UI.
 *
 * The one thing a persona cannot change is that the agent is an AI: the
 * `declaredAi` field is the literal `true`, and the interface always shows
 * the AI label (`demo.fintaroAiLabel`) beside the name.
 */
import type { TranslationKey } from '@app/lib/i18n';
import type { DemoLocale } from '../../store/types';

/** What the avatar shows: the first letter of the name, or a small SVG. */
export type PersonaAvatar =
  | { kind: 'monogram'; letter?: string }
  /** Trusted markup only (a preset); never something a visitor typed. */
  | { kind: 'svg'; svg: string };

/** The lines a persona says in its own words; absent ones use the defaults. */
export type PersonaPhraseId =
  | 'greeting'
  | 'learning'
  | 'myTurn'
  | 'learned'
  | 'done'
  | 'stuck';

export type Localized = { de: string; en: string };

export type AgentPersona = {
  id: string;
  /** What the agent is called: "Fintaro". */
  name: string;
  /** An AI, always. The type keeps a persona from claiming otherwise. */
  declaredAi: true;
  /** The role in words, shown beside the name ("KI in Ausbildung"). */
  roleKey: TranslationKey;
  avatar: PersonaAvatar;
  /**
   * How it speaks, in a sentence: for people reading the persona and for a
   * model that words free text. The kit's `voice.tone` fills in when absent.
   */
  tone?: Partial<Localized>;
  /** Replaces a default line; `{{name}}` is filled in. */
  phrases?: Partial<Record<PersonaPhraseId, Localized>>;
};

/** The default wording: one translation key per line, `{{name}}` inside. */
export const DEFAULT_PHRASE_KEYS: Record<PersonaPhraseId, TranslationKey> = {
  greeting: 'demo.fintaroPhraseGreeting',
  learning: 'demo.fintaroPhraseLearning',
  myTurn: 'demo.fintaroPhraseMyTurn',
  learned: 'demo.fintaroPhraseLearned',
  done: 'demo.fintaroPhraseDone',
  stuck: 'demo.fintaroPhraseStuck',
};

export const FINTARO_PERSONA: AgentPersona = {
  id: 'fintaro',
  name: 'Fintaro',
  declaredAi: true,
  roleKey: 'demo.fintaroRole',
  avatar: { kind: 'monogram' },
  tone: {
    de: 'freundlich, aufmerksam und sachlich; spricht Sie an, lernt gern dazu und sagt offen, dass es eine KI ist',
    en: 'friendly, attentive and matter-of-fact; addresses people politely, likes to learn and says openly that it is an AI',
  },
};

/**
 * The live agent under Original Macro and every kit without a house AI of
 * its own: named after the product it shows, never after another brand.
 */
export const MACRO_PERSONA: AgentPersona = {
  id: 'macro-ai',
  name: 'Macro',
  declaredAi: true,
  roleKey: 'demo.fintaroRole',
  avatar: { kind: 'monogram' },
  tone: FINTARO_PERSONA.tone,
};

/** The persona wherever no kit names one. */
export const DEFAULT_PERSONA = MACRO_PERSONA;

/**
 * The house AI of the Kira Secure Suite kits: Kira, an AI as well. Never in
 * Fintaro's colours or wordmark: the avatar is the kit's accent with her
 * initial, the AI label beside her name.
 */
export const KIRA_PERSONA: AgentPersona = {
  id: 'kira',
  name: 'Kira',
  declaredAi: true,
  roleKey: 'demo.fintaroRole',
  avatar: { kind: 'monogram' },
  tone: {
    de: 'ruhig, präzise und sicherheitsbewusst; spricht Sie an und sagt offen, dass sie eine KI ist',
    en: 'calm, precise and security-minded; addresses people politely and says openly that it is an AI',
  },
};

/**
 * The Branding Studio's Kira Secure Suite kits (`studio/presets`, group
 * `kira`); `persona.test.ts` keeps the list in step with the presets.
 */
export const KIRA_KIT_IDS = [
  'kira',
  'kira-editorial',
  'kira-sculptural',
  'kira-bento',
] as const;

/** The Fintaro kits (`studio/presets`, group `brands`): Fintaro is their house AI. */
export const FINTARO_KIT_IDS = [
  'fintaro-workspace',
  'fintaro-website',
] as const;

const registry = new Map<string, AgentPersona>([
  ...KIRA_KIT_IDS.map((kitId) => [kitId, KIRA_PERSONA] as const),
  ['fimura', { ...FINTARO_PERSONA, id: 'fimura', name: 'FIMURA' }],
  ...FINTARO_KIT_IDS.map((kitId) => [kitId, FINTARO_PERSONA] as const),
]);

/** Makes `persona` the agent of the Branding Studio kit `kitId`. */
export function registerPersona(kitId: string, persona: AgentPersona): void {
  registry.set(kitId, persona);
}

/**
 * The house AI a kit brings as its own person in the workspace (Kira under
 * the Kira kits, Fintaro under the Fintaro kits); undefined for Original
 * Macro and every other kit.
 */
export function housePersonaForKit(
  kitId: string | undefined
): AgentPersona | undefined {
  return kitId ? registry.get(kitId) : undefined;
}

/**
 * The persona of a kit: its house AI, else Macro's own agent (the live
 * agent under Original Macro and every kit without its own).
 */
export function personaForKit(kitId: string | undefined): AgentPersona {
  return housePersonaForKit(kitId) ?? DEFAULT_PERSONA;
}

/** A known persona by its id (an agent account's address names it). */
export function personaById(id: string): AgentPersona | undefined {
  if (id === MACRO_PERSONA.id) return MACRO_PERSONA;
  if (id === FINTARO_PERSONA.id) return FINTARO_PERSONA;
  return [...registry.values()].find((persona) => persona.id === id);
}

/**
 * The parameters every agent title takes (`demo.fintaroChapter*Title`,
 * scene titles, commands, examples): `{{name}}` is the persona's name.
 * Pass them at every `t(titleKey)`; other titles ignore them.
 */
export function personaParams(persona: AgentPersona): { name: string } {
  return { name: persona.name };
}

/** The kit fields a persona reads; a `BrandKit` satisfies it. */
export type PersonaKit = {
  id: string;
  voice?: { tone?: Partial<Localized> };
};

/** The persona's tone, else the kit's `voice.tone`, else nothing. */
export function resolveTone(
  persona: AgentPersona,
  kit: PersonaKit | undefined,
  locale: DemoLocale
): string | undefined {
  return persona.tone?.[locale] ?? kit?.voice?.tone?.[locale];
}

/** The letter in the avatar: the given one, else the name's first. */
export function avatarLetter(persona: AgentPersona): string {
  const given =
    persona.avatar.kind === 'monogram' ? persona.avatar.letter : undefined;
  const letter = [...(given ?? persona.name).trim()][0] ?? '?';
  return letter.toLocaleUpperCase();
}

/**
 * One of the persona's lines in the interface language. `translate` is the
 * app's `t` (passed in so this module stays free of the app).
 */
export function personaPhrase(
  persona: AgentPersona,
  id: PersonaPhraseId,
  /** Undefined in another interface language: the translated line is said. */
  locale: DemoLocale | undefined,
  translate: (
    key: TranslationKey,
    params?: Record<string, string | number>
  ) => string
): string {
  const own = locale ? persona.phrases?.[id]?.[locale] : undefined;
  if (own) return own.replaceAll('{{name}}', persona.name);
  return translate(DEFAULT_PHRASE_KEYS[id], { name: persona.name });
}

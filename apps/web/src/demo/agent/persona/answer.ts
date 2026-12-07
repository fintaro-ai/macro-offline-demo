/**
 * What the house AI answers in its chat (`handlers/.../house-ai.ts`): a
 * message to it, or a mention of it, is matched with the live agent's own
 * matcher and catalogue. With the demo's tools a request the agent can show
 * is handed to the live agent (`hand-over.ts`), which plays it on screen;
 * without them the AI answers in words: who it is, what it can do, or that
 * it cannot show this here. Loaded only when someone writes to the AI.
 *
 * The answer is chat data in the world's language, like the colleagues'
 * replies (`live.ts`); chapter titles and examples come through `t`.
 */

import type { TranslationKey } from '@app/lib/i18n';
import { inEnglish, interfaceLanguage, t } from '@app/lib/i18n';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { demoCommandOffered } from '../../settings/access';
import type { DemoLocale } from '../../store/types';
import { AGENT_COMMANDS } from '../commands';
import { commandPhrases, loadGermanPhrases } from '../commands/phrases';
import type { AgentCommand, Choice, CommandWorld } from '../core/catalogue';
import { foldText, matchCommand } from '../core/matcher';
import { chaptersFor } from '../scripts';
import { personaHandOver } from './hand-over';
import { type AgentPersona, personaParams } from './persona';

export type PersonaAnswer = {
  /** The reply, posted as the AI. */
  text: string;
  /** Starts the live agent on the request; absent when it answers in words. */
  handOver?: () => Promise<unknown>;
  /** What the request matched, for tests: a command id or a kind of talk. */
  matched: string;
};

export type PersonaRequest = {
  /** The message as plain text, mentions reduced to names. */
  request: string;
  persona: AgentPersona;
  locale: DemoLocale;
  now?: Date;
  /** Phone layout: commands that need a desktop are not offered. */
  touch?: boolean;
};

const GREETING =
  /\b(hallo|hi|hey|servus|gruss gott|moin|guten (tag|morgen|abend)|hello|good (morning|afternoon|evening))\b/;
const HELP =
  /(was kannst du|was konnen sie|was koennen sie|wobei hilfst|hilfe|help|what can you|what do you do)/;
const THANKS = /\b(danke|vielen dank|thanks|thank you|thx)\b/;

/** How many example requests an answer suggests. */
const EXAMPLES = 3;

/** The commands that show the persona, then the basics, for "what can you do". */
const HELP_COMMANDS = [
  'fintaro-introduce',
  'fintaro-offer',
  'fintaro-inbox',
  'fintaro-booking',
  'show-area',
  'create-task',
];

function inWorld(locale: DemoLocale, message: () => string): string {
  return locale === 'en' && interfaceLanguage() !== 'en'
    ? inEnglish(message)
    : message();
}

function offeredCommands(touch: boolean): AgentCommand[] {
  return AGENT_COMMANDS.filter(
    (command) => (command.touch || !touch) && demoCommandOffered(command.id)
  );
}

function world(touch: boolean, persona: AgentPersona): CommandWorld {
  const named = personaParams(persona);
  const chapters: Choice[] = chaptersFor(touch).map((chapter) => ({
    id: chapter.id,
    label: t(chapter.titleKey, named),
    names: [t(chapter.titleKey, named), chapter.id, ...(chapter.names ?? [])],
  }));
  return { chapters, fintaroLessons: [] };
}

function examples(
  commands: readonly AgentCommand[],
  persona: AgentPersona,
  locale: DemoLocale
): string {
  const named = personaParams(persona);
  return commands
    .flatMap((command) => command.exampleKeys.slice(0, 1))
    .slice(0, EXAMPLES)
    .map((key: TranslationKey) => `„${inWorld(locale, () => t(key, named))}“`)
    .join(', ');
}

function introduction(persona: AgentPersona, locale: DemoLocale): string {
  const { name } = persona;
  return locale === 'de'
    ? `Ich bin ${name}, eine KI in Ihrem Team. Hier im Chat beantworte ich kurze Fragen; in Kanälen erreichen Sie mich mit @${name}, und Aufgaben können Sie mir zuweisen. Als KI kann ich mich irren: Prüfen Sie Wichtiges bitte nach.`
    : `I’m ${name}, an AI on your team. Here in the chat I answer short questions; in channels you reach me with @${name}, and you can assign me tasks. As an AI I can be wrong, so please check anything important.`;
}

/** The AI's answer to one message. */
export async function answerPersonaMessage(
  input: PersonaRequest
): Promise<PersonaAnswer> {
  const { persona, locale } = input;
  const touch = input.touch ?? isTouchDevice();
  const folded = foldText(input.request);
  const commands = offeredCommands(touch);
  const help = () =>
    commands.filter((command) => HELP_COMMANDS.includes(command.id));
  const suggest = (list: readonly AgentCommand[]) =>
    examples(list.length > 0 ? list : help(), persona, locale);

  await loadGermanPhrases();
  const match = matchCommand(
    input.request,
    commands,
    world(touch, persona),
    input.now ?? new Date(),
    commandPhrases
  );

  if (match.kind === 'match' && match.command.id === 'fintaro-introduce') {
    return { text: introduction(persona, locale), matched: match.command.id };
  }
  if (match.kind === 'match') {
    const title = inWorld(locale, () =>
      t(match.command.titleKey, personaParams(persona))
    );
    const live = personaHandOver();
    if (live) {
      return {
        text:
          locale === 'de'
            ? `Gern, ich zeige es Ihnen: ${title}.`
            : `Sure, let me show you: ${title}.`,
        handOver: () => live(input.request),
        matched: match.command.id,
      };
    }
    return {
      text:
        locale === 'de'
          ? `„${title}“ kann ich Ihnen in dieser Demo noch nicht selbst vorführen. Hier im Chat stelle ich mich vor und sage Ihnen, was ich kann.`
          : `I can’t show you “${title}” myself in this demo yet. Here in the chat I introduce myself and tell you what I can do.`,
      matched: match.command.id,
    };
  }
  if (THANKS.test(folded)) {
    return {
      text: locale === 'de' ? 'Gern geschehen!' : 'You’re welcome!',
      matched: 'thanks',
    };
  }
  if (HELP.test(folded)) {
    return {
      text:
        locale === 'de'
          ? `Fragen Sie mich zum Beispiel: ${suggest(help())}.`
          : `Ask me, for example: ${suggest(help())}.`,
      matched: 'help',
    };
  }
  if (GREETING.test(folded)) {
    return { text: introduction(persona, locale), matched: 'greeting' };
  }
  const nearest =
    match.kind === 'incomplete' ? [match.command] : match.suggestions;
  return {
    text:
      locale === 'de'
        ? `Das habe ich nicht ganz verstanden. Fragen Sie mich zum Beispiel: ${suggest(nearest)}.`
        : `I didn’t quite get that. Ask me, for example: ${suggest(nearest)}.`,
    matched: 'unknown',
  };
}

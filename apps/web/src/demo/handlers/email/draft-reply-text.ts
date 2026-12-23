/**
 * The words of Draft reply (`draft-reply.ts`), written without a model: a
 * draft is taken apart into its greeting, its paragraphs, its numbered points
 * and its signature, and put together again with another opening, closing and
 * sign-off. Points, and whatever the person wrote themselves, stay as they
 * are; only a shorter version cuts their own paragraphs to the first sentence.
 * An instruction that says what to write adds that and changes nothing else.
 */
import type { DemoLocale } from '../../store/types';

export type DraftTone = 'plain' | 'shorter' | 'warmer';

/** What the reply is to: somebody's mail, or one's own. */
export type ReplyKind = 'mail' | 'followUp';

/** The words around what a reply says. */
export type ReplyCopy = {
  opening: string;
  closing: string;
  signOff: string;
};

type MailCopy = ReplyCopy & {
  /** For a reply that says nothing of its own yet. */
  body: string;
};

const TONES: readonly DraftTone[] = ['plain', 'shorter', 'warmer'];
const KINDS: readonly ReplyKind[] = ['mail', 'followUp'];

const COPY: Record<
  DemoLocale,
  Record<ReplyKind, Record<DraftTone, MailCopy>>
> = {
  de: {
    mail: {
      plain: {
        opening: 'vielen Dank für die Nachricht zu „{subject}“.',
        body: 'Ich sehe mir das an und melde mich mit einer genauen Antwort.',
        closing: 'Bei Fragen bin ich gern erreichbar.',
        signOff: 'Freundliche Grüße',
      },
      shorter: {
        opening: 'danke für die Nachricht zu „{subject}“.',
        body: 'Ich melde mich mit einer genauen Antwort.',
        closing: '',
        signOff: 'Beste Grüße',
      },
      warmer: {
        opening: 'herzlichen Dank für die Nachricht zu „{subject}“.',
        body: 'Ich sehe mir alles in Ruhe an und melde mich mit einer genauen Antwort.',
        closing: 'Ich freue mich auf den weiteren Austausch.',
        signOff: 'Herzliche Grüße',
      },
    },
    followUp: {
      plain: {
        opening: 'ich möchte an meine Nachricht zu „{subject}“ erinnern.',
        body: 'Gibt es dazu schon eine Rückmeldung?',
        closing: 'Vielen Dank im Voraus.',
        signOff: 'Freundliche Grüße',
      },
      shorter: {
        opening: 'kurz zu meiner Nachricht zu „{subject}“.',
        body: 'Gibt es dazu schon etwas Neues?',
        closing: '',
        signOff: 'Beste Grüße',
      },
      warmer: {
        opening:
          'ich komme gern noch einmal auf meine Nachricht zu „{subject}“ zurück.',
        body: 'Über eine kurze Rückmeldung freue ich mich sehr.',
        closing: 'Herzlichen Dank im Voraus.',
        signOff: 'Herzliche Grüße',
      },
    },
  },
  en: {
    mail: {
      plain: {
        opening: 'Thank you for your message about “{subject}”.',
        body: 'I will look into it and get back to you with a detailed answer.',
        closing: 'Please let me know if you have any questions.',
        signOff: 'Kind regards',
      },
      shorter: {
        opening: 'Thanks for your message about “{subject}”.',
        body: 'I will get back to you with a detailed answer.',
        closing: '',
        signOff: 'Best regards',
      },
      warmer: {
        opening: 'Thank you so much for your message about “{subject}”.',
        body: 'I will go through everything carefully and get back to you with a detailed answer.',
        closing: 'I am looking forward to staying in touch.',
        signOff: 'Warm regards',
      },
    },
    followUp: {
      plain: {
        opening: 'I am following up on my message about “{subject}”.',
        body: 'Is there any news on this yet?',
        closing: 'Thank you in advance.',
        signOff: 'Kind regards',
      },
      shorter: {
        opening: 'A quick follow-up on my message about “{subject}”.',
        body: 'Is there any news yet?',
        closing: '',
        signOff: 'Best regards',
      },
      warmer: {
        opening: 'I would like to come back to my message about “{subject}”.',
        body: 'I would be very glad to hear from you.',
        closing: 'Thank you very much in advance.',
        signOff: 'Warm regards',
      },
    },
  },
};

const SHORTER = /kürz|kurz|knapp|short|brief|concise/i;
const WARMER =
  /freundlich|herzlich|wärmer|warm|nett|persönlich|friendl|cordial|personal/i;

/** The tone an instruction asks for; shorter wins where it asks for both. */
export function draftTone(instruction: string): DraftTone {
  if (SHORTER.test(instruction)) return 'shorter';
  return WARMER.test(instruction) ? 'warmer' : 'plain';
}

/** Wishes for the wording itself, which never go into the mail. */
const ABOUT_THE_WORDING =
  /kürzer|knapper|freundlicher|herzlicher|wärmer|persönlicher|netter|lockerer|förmlicher|\bzu (?:lang|kurz|steif|förmlich|kühl)|shorter|briefer|friendlier|warmer|nicer|\bmore (?:personal|friendly|formal)|\btoo (?:long|short|stiff|formal|cold)|^(?:ich|wir|i|we)\b.*\b(?:hätten?|möchten?|will|wollen|want|would like)\b.*\b(?:es|text|mail|entwurf|ton|it|draft|tone)\b/i;
const SAY_THAT =
  /(?:^|\s)(?:(?:sag|schreib|teil|bestätig|erwähn)\S*|(?:say|tell|write|mention|confirm|let)\b).*?\s(dass|that)\s+(.+?)[\s.!]*$/i;
const PRONOUN = /^(?:ich|wir|er|sie|es|ihr|das|man)$/i;
/** What stands after "schreib dazu:", "sag," or "say" is worded already. */
const SAY_THIS =
  /(?:^|\s)(?:(?:sag|schreib|ergänz|füg|erwähn)\S*|(?:say|write|add|mention)\b)[^:,]*?(?:([:,])\s*|\s(?=(?:we|i|our)\b))(.+)$/i;
/** The writer speaks: a sentence for the mail, not a request about it. */
const STATEMENT = /^(?:ich|wir|unsere?|we|i|our)(?!\p{L})/iu;
/** The common verbs a German main clause takes apart ("rufen … an"). */
const SEPARABLE =
  /^(an|ab|auf|aus|ein|mit|nach|vorbei|vor|zurück|zu)((?:ruf|sag|schick|biet|komm|bring|hol|send|geb|nehm|mach|teil|schau|fang|meld|lad|stell)\S*)$/;

const capitalized = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

const unquoted = (text: string) =>
  text.trim().replace(/^[„“”"]+|[„“”"]+$/g, '');

/** A sentence the instruction gives word for word. */
function givenSentence(instruction: string): string | undefined {
  if (ABOUT_THE_WORDING.test(instruction)) return undefined;
  const [, mark, words = instruction] = SAY_THIS.exec(instruction) ?? [];
  const sentence = capitalized(unquoted(words));
  if (mark !== ':' && !STATEMENT.test(sentence)) return undefined;
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}

/**
 * What an instruction wants said, as a sentence: "Schreib noch, dass wir heute
 * telefonieren" gives "Wir telefonieren heute."
 */
function saidSentence(instruction: string): string | undefined {
  const asked = unquoted(instruction.replace(/\s+/g, ' '));
  const [, conjunction = '', clause = ''] = SAY_THAT.exec(asked) ?? [];
  if (!clause) return givenSentence(asked);
  if (conjunction.toLowerCase() === 'that') return `${capitalized(clause)}.`;

  // A German clause ends on its verb, which goes second in a sentence.
  const words = clause.split(' ');
  const [subject = ''] = words;
  const last = words.at(-1) ?? '';
  if (words.length < 2 || !PRONOUN.test(subject))
    return `Ich gebe gern Bescheid, dass ${clause}.`;
  const [, prefix, verb = last] = SEPARABLE.exec(last) ?? [];
  return `${[capitalized(subject), verb, ...words.slice(1, -1), prefix]
    .filter(Boolean)
    .join(' ')}.`;
}

const GREETING =
  /^(?:hallo|guten (?:tag|morgen|abend)|liebe[rs]?|sehr geehrte[rs]?|servus|hi|hello|hey|dear|good (?:morning|afternoon|evening))(?!\p{L})(?:[^.?,]{0,60}|.{0,60}[,!])$/iu;
const SIGN_OFF =
  /^(?:mit )?(?:(?:freundliche|beste|liebe|herzliche|viele|schöne)\S* grüße\S*|(?:kind|best|warm) (?:regards|wishes)|regards|best|cheers|sincerely|lg|mfg)(?: (?:aus|from) .{1,30})?[,.!]?$/i;
const isPoint = (text: string) => /^\d+[.)]\s/.test(text);
const THANKS = /^(?:vielen |herzlichen )?dank|^thank/i;

type DraftParts = {
  greeting: string | undefined;
  /** Paragraphs, and each numbered point as one of its own. */
  items: string[];
  signOff: string | undefined;
  /** Everything under the sign-off, the line break before it included. */
  signature: string | undefined;
};

/** Points written line under line come apart; other lines stay together. */
function itemsOf(paragraph: string): string[] {
  const items: string[] = [];
  for (const line of paragraph.split('\n')) {
    const last = items.at(-1);
    if (last === undefined || isPoint(line)) items.push(line);
    else items[items.length - 1] = `${last}\n${line}`;
  }
  return items;
}

export function splitDraft(text: string): DraftParts {
  const lines = text
    .replace(/\u00a0/g, ' ')
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim());
  const greeting = GREETING.test(lines[0] ?? '') ? lines.shift() : undefined;
  const signOff = lines.findLastIndex((line) => SIGN_OFF.test(line));
  const body = signOff < 0 ? lines : lines.slice(0, signOff);
  return {
    greeting,
    items: body
      .join('\n')
      .split(/\n{2,}/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean)
      .flatMap(itemsOf),
    signOff: lines[signOff],
    signature:
      signOff < 0
        ? undefined
        : lines
            .slice(signOff + 1)
            .map((line) => `\n${line}`)
            .join(''),
  };
}

/** The first sentence; an abbreviation's dot ends none. */
function firstSentence(paragraph: string): string {
  return (
    /^[\s\S]*?[\p{L}\d]{5,}[.!?](?=\s+\p{Lu})/u.exec(paragraph)?.[0] ??
    paragraph
  );
}

/** `text` with one more paragraph, above its closing words and sign-off. */
function withSentence(
  text: string,
  sentence: string,
  closings: ReadonlySet<string>
): string {
  const paragraphs = text.trim().split(/\n{2,}/);
  const signOff = paragraphs.findLastIndex((paragraph) =>
    SIGN_OFF.test(paragraph.split('\n')[0] ?? '')
  );
  const end = signOff < 0 ? paragraphs.length : signOff;
  const at = closings.has(paragraphs[end - 1] ?? '') ? end - 1 : end;
  return [...paragraphs.slice(0, at), sentence, ...paragraphs.slice(at)].join(
    '\n\n'
  );
}

/** Points line under line, and one sentence of everything else. */
function tightened(items: readonly string[]): string {
  return items
    .map((item, index) => {
      if (!isPoint(item)) return `\n\n${firstSentence(item)}`;
      return `${isPoint(items[index - 1] ?? '') ? '\n' : '\n\n'}${item}`;
    })
    .join('')
    .trimStart();
}

/** The wording around a prepared draft's answers, as it was written. */
function wordingOf(prepared: string): ReplyCopy {
  const { items, signOff = '' } = splitDraft(prepared);
  return {
    opening: items.slice(0, items.findIndex(isPoint)).join('\n\n'),
    closing: items.slice(items.findLastIndex(isPoint) + 1).join('\n\n'),
    signOff,
  };
}

/** `copy` about `subject`; a mail without one is just "the message". */
function about(copy: MailCopy, subject: string): MailCopy {
  const clean = subject.replace(/^(?:(?:re|aw|wg|fwd?)\s*:\s*)+/i, '').trim();
  const fill = (text: string) =>
    clean
      ? text.replace('{subject}', () => clean)
      : text.replace(/ (?:zu|about) [„“]\{subject\}[“”]/, '');
  return { ...copy, opening: fill(copy.opening) };
}

export type ReplyInput = {
  /** The draft to write anew; empty for a first one. */
  text: string;
  instruction: string;
  locale: DemoLocale;
  kind: ReplyKind;
  subject: string;
  /** For a draft that has none. */
  greeting: string;
  name: string;
  /** A prepared draft with numbered answers, and its wording in another tone. */
  prepared?: {
    text: string;
    tones: Record<Exclude<DraftTone, 'plain'>, ReplyCopy>;
  };
};

/** The reply's whole text, a blank line between its paragraphs. */
export function writeReply(input: ReplyInput): string {
  const { prepared } = input;
  const copyFor = (kind: ReplyKind, tone: DraftTone) =>
    about(COPY[input.locale][kind][tone], input.subject);
  const preparedCopies = prepared && {
    plain: wordingOf(prepared.text),
    ...prepared.tones,
  };

  // Sentences written here before, in any tone, make way for the new ones.
  const general = KINDS.flatMap((kind) =>
    TONES.map((tone) => copyFor(kind, tone))
  );
  const written = [...general, ...Object.values(preparedCopies ?? {})];
  const closings = new Set(
    written.map(({ closing }) => closing).filter(Boolean)
  );
  const own = new Set([
    ...closings,
    ...written.map(({ opening }) => opening),
    ...general.flatMap(({ opening, body }) => [body, `${opening} ${body}`]),
  ]);

  const said = saidSentence(input.instruction);
  if (said && input.text.trim())
    return withSentence(input.text, said, closings);

  const tone = draftTone(input.instruction);
  const parts = splitDraft(input.text);
  const kept = said ? [said] : parts.items.filter((item) => !own.has(item));

  const [first] = kept;
  const mailCopy = copyFor(input.kind, tone);
  const copy = (kept.some(isPoint) && preparedCopies?.[tone]) || mailCopy;

  const opening = () => {
    if (first === undefined) return `${mailCopy.opening} ${mailCopy.body}`;
    if (isPoint(first)) return copy.opening;
    // The person's own beginning stands, unless it still needs a thank-you.
    const begins =
      tone === 'shorter' || copy.opening.endsWith(':') || THANKS.test(first);
    return begins ? '' : copy.opening;
  };

  const content = tone === 'shorter' ? tightened(kept) : kept.join('\n\n');

  return [
    parts.greeting ?? input.greeting,
    opening(),
    content,
    copy.closing,
    `${copy.signOff}${parts.signature ?? `\n${input.name}`}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

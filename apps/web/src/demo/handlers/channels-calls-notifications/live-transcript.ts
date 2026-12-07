/**
 * The live transcript of a running call: a scripted dialogue whose lines
 * appear one by one as time passes since the dialogue began, the way a real
 * call record gains segments while people talk. The app sees them by
 * refetching the call record (every 15 s while joined).
 */
import type { DemoLocale } from '../../store/types';
import type { CallRow, TranscriptSegment } from './model';

export type LiveScriptLine = { speakerId: string; content: string };

/** Time before the first line starts. */
const LEAD_MS = 3000;
/** Lines already spoken when a call that was running is first looked at. */
export const LIVE_PRE_ROLL_LINES = 6;

/** 5, 6 or 7 seconds per line, varied so the rhythm sounds spoken. */
function gapMs(index: number): number {
  return 5000 + ((index * 7) % 3) * 1000;
}

/** Offset of line `index`'s start from the dialogue's beginning. */
export function lineOffsetMs(index: number): number {
  let offset = LEAD_MS;
  for (let k = 0; k < index; k += 1) offset += gapMs(k);
  return offset;
}

function lineEndMs(index: number): number {
  return lineOffsetMs(index) + gapMs(index) - 600;
}

/**
 * When the dialogue begins for a call that has no stored start yet: early
 * enough that the first {@link LIVE_PRE_ROLL_LINES} lines are already spoken,
 * never before the call started.
 */
export function liveScriptStartFor(startedAt: string, now: number): string {
  const start = Date.parse(startedAt);
  const from = now - lineEndMs(LIVE_PRE_ROLL_LINES - 1);
  return new Date(
    Number.isFinite(start) ? Math.max(start, from) : from
  ).toISOString();
}

const GENERIC: Record<DemoLocale, string[]> = {
  de: [
    'Hallo zusammen, hört ihr mich gut?',
    'Ja, alles klar. Bild und Ton passen.',
    'Super. Ich will nur kurz den Stand abgleichen, das dauert keine zehn Minuten.',
    'Gerne. Soll ich mit meinem Teil anfangen?',
    'Ja, leg los.',
    'Der Entwurf ist fertig, mir fehlen nur noch die Zahlen vom letzten Monat.',
    'Die schicke ich dir gleich nach dem Call.',
    'Perfekt, dann kann ich das heute noch abschließen.',
    'Gibt es irgendwo Probleme, von denen wir wissen sollten?',
    'Eine Sache: Der Termin am Donnerstag kollidiert mit der Kundenpräsentation.',
    'Dann verschieben wir unseren auf Freitagvormittag. Passt das?',
    'Freitag um zehn geht bei mir.',
    'Bei mir auch.',
    'Gut. Und wie weit sind wir mit der Abstimmung im Team?',
    'Die meisten haben schon Feedback gegeben, zwei Antworten fehlen noch.',
    'Ich hake da morgen früh noch mal nach.',
    'Danke. Dann fasse ich zusammen: Zahlen kommen heute, Termin ist Freitag um zehn.',
    'Und das Feedback holen wir bis morgen Mittag ein.',
    'Genau. Wer schreibt die Notizen in den Kanal?',
    'Das übernehme ich.',
    'Prima. Sonst noch etwas?',
    'Nein, von meiner Seite nicht.',
    'Von mir auch nicht. Danke euch!',
    'Danke, bis später!',
  ],
  en: [
    'Hi everyone, can you hear me okay?',
    'Yes, all good. Audio and video are fine.',
    'Great. I just want to check where we stand, this will take less than ten minutes.',
    'Sure. Should I start with my part?',
    'Yes, go ahead.',
    'The draft is done, I am only missing last month’s numbers.',
    'I will send them to you right after the call.',
    'Perfect, then I can wrap it up today.',
    'Are there any problems we should know about?',
    'One thing: the meeting on Thursday clashes with the customer presentation.',
    'Then we move ours to Friday morning. Does that work?',
    'Friday at ten works for me.',
    'For me too.',
    'Good. And how far are we with the team review?',
    'Most people have given feedback, two answers are still missing.',
    'I will follow up on that tomorrow morning.',
    'Thanks. So to sum up: the numbers come today, the meeting is Friday at ten.',
    'And we collect the feedback by tomorrow noon.',
    'Exactly. Who posts the notes in the channel?',
    'I will.',
    'Great. Anything else?',
    'No, nothing from my side.',
    'Nothing from me either. Thanks, everyone!',
    'Thanks, talk later!',
  ],
};

/**
 * Who speaks the generic dialogue, in turn: the colleagues in the room and
 * whoever started the call, not the viewer, unless that leaves fewer than
 * two. Built from fields fixed at the start, so a line keeps its speaker
 * when people join or leave.
 */
export function liveSpeakers(call: CallRow, viewer: string): string[] {
  const pool = [
    ...new Set([call.createdBy, ...(call.liveColleagues ?? [])]),
  ].filter((id) => id !== viewer);
  return pool.length < 2 ? [...pool, viewer] : pool;
}

/** The call's dialogue: its own script, else the generic one with speakers in turn. */
export function liveScriptOf(
  call: CallRow,
  locale: DemoLocale,
  viewer: string
): LiveScriptLine[] {
  if (call.liveScript?.length) return call.liveScript;
  const speakers = liveSpeakers(call, viewer);
  return GENERIC[locale].map((content, index) => ({
    speakerId: speakers[index % speakers.length] ?? call.createdBy,
    content,
  }));
}

/**
 * The lines spoken by `now`: each once it has ended, with stable ids
 * (`<callId>:live:<n>`) and times relative to `from`, the dialogue's start.
 */
export function releasedLiveTranscript(
  call: CallRow,
  script: LiveScriptLine[],
  from: string,
  now: number
): TranscriptSegment[] {
  const start = Date.parse(from);
  if (!Number.isFinite(start)) return [];
  const lines: TranscriptSegment[] = [];
  for (const [index, line] of script.entries()) {
    const endedAt = start + lineEndMs(index);
    if (endedAt > now) break;
    lines.push({
      transcriptId: `${call.id}:live:${index}`,
      sequenceNum: index,
      speakerId: line.speakerId,
      content: line.content,
      startedAt: new Date(start + lineOffsetMs(index)).toISOString(),
      endedAt: new Date(endedAt).toISOString(),
    });
  }
  return lines;
}

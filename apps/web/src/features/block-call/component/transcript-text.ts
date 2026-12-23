import { formatVideoTimestamp } from '@core/util/duration';

export type TranscriptLine = {
  speaker: string;
  /** Since the call's start; null when the segment has no usable time. */
  seconds: number | null;
  content: string;
};

/** A transcript as plain text: "Speaker (0:42): what was said", line by line. */
export function transcriptText(lines: readonly TranscriptLine[]): string {
  return lines
    .map(({ speaker, seconds, content }) => {
      const time =
        seconds === null ? '' : ` (${formatVideoTimestamp(seconds)})`;
      return `${speaker}${time}: ${content.trim()}`;
    })
    .join('\n');
}

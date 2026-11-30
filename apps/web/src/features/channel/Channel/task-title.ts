import { trimEdgeUserMentions } from '@core/util/taskExtraction';
import { markdownToSavedText } from '@macro-inc/lexical-core/utils/parsers';

const MAX_TITLE_LENGTH = 70;

/** The title a task created from a channel message starts with. */
export function taskTitleFromMessage(content: string): string {
  const text = markdownToSavedText(trimEdgeUserMentions(content)).trim();
  return text.length > MAX_TITLE_LENGTH
    ? `${text.slice(0, MAX_TITLE_LENGTH)}...`
    : text;
}

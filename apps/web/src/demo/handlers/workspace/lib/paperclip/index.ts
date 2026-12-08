import { demoPaperclip } from './demo';
import type { PaperclipAdapter } from './types';

/** The digital team: always the demo store in the offline demo. */
export function paperclip(): PaperclipAdapter {
  return demoPaperclip;
}

export * from './types';

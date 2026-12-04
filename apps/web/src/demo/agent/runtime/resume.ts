/**
 * What the agent picks up after a page reload: a tour the start dialog or a
 * test asked for in another language, or the last words of a command that
 * reloads the page (the language switch). Kept under the demo's storage
 * prefix, which restarts and language switches keep.
 */
import { z } from 'zod';
import { DEMO_STORAGE_PREFIX } from '../../store/meta';

const RESUME_KEY = `${DEMO_STORAGE_PREFIX}agent-resume`;

/** A note older than this belongs to a reload that never happened. */
const MAX_AGE_MS = 60_000;

const resumeSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('run'),
    /** Undefined runs the whole tour. */
    chapterId: z.string().optional(),
    speed: z.number().positive().optional(),
  }),
  z.object({ kind: z.literal('language'), locale: z.string() }),
]);

const storedSchema = z.object({ at: z.number(), note: resumeSchema });

export type ResumeNote = z.infer<typeof resumeSchema>;

export function rememberAfterReload(note: ResumeNote): void {
  try {
    localStorage.setItem(RESUME_KEY, JSON.stringify({ at: Date.now(), note }));
  } catch {
    // Without storage the agent simply does not continue after the reload.
  }
}

/** Reads and forgets the note left before the reload. */
export function takeResumeNote(): ResumeNote | undefined {
  try {
    const raw = localStorage.getItem(RESUME_KEY);
    if (!raw) return undefined;
    localStorage.removeItem(RESUME_KEY);

    const stored = storedSchema.safeParse(JSON.parse(raw));
    if (!stored.success) return undefined;
    if (Date.now() - stored.data.at > MAX_AGE_MS) return undefined;
    return stored.data.note;
  } catch {
    return undefined;
  }
}

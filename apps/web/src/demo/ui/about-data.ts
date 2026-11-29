/**
 * The facts „Über diese Demo“ shows, written at build time by
 * `scripts/build-about.ts` into `assets/demo-shell/about.json` and loaded
 * with the dialog. Missing or malformed facts read as unknown (pending).
 */
import { z } from 'zod';

const pullRequestSchema = z.object({
  number: z.number(),
  title: z.string(),
  status: z.enum(['scripted', 'resolved', 'skipped']),
});

const aboutFactsSchema = z.object({
  upstream: z
    .object({ repo: z.string(), commit: z.string(), date: z.string() })
    .nullable()
    .catch(null),
  pullRequests: z
    .object({
      total: z.number(),
      integrated: z.number(),
      scripted: z.number(),
      resolved: z.number(),
      skipped: z.number(),
      items: z.array(pullRequestSchema),
    })
    .nullable()
    .catch(null),
});

export type DemoAboutFacts = z.infer<typeof aboutFactsSchema>;
export type DemoPullRequest = z.infer<typeof pullRequestSchema>;

const UNKNOWN: DemoAboutFacts = { upstream: null, pullRequests: null };

export async function loadAboutFacts(): Promise<DemoAboutFacts> {
  try {
    const module = await import('../assets/demo-shell/about.json');
    const parsed = aboutFactsSchema.safeParse(module.default);
    return parsed.success ? parsed.data : UNKNOWN;
  } catch {
    return UNKNOWN;
  }
}

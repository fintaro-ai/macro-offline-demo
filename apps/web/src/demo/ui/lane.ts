/**
 * The demo lane this build is (docs/demo/HOSTING.md, „Lanes“): its name from
 * `VITE_DEMO_STORAGE_SCOPE`, and what it was built from, read from the
 * `lane.json` the lane workflow puts next to the page
 * (`scripts/demo-pages/lane-merge.mjs`). The root build has no lane.
 */
import { z } from 'zod';

export const DEMO_LANE: string | undefined =
  import.meta.env.VITE_DEMO_STORAGE_SCOPE?.trim() || undefined;

const PULL = z.object({ number: z.number().int(), sha: z.string() });

const LANE_INFO = z.object({
  lane: z.string(),
  main: z.object({ sha: z.string().min(7) }),
  merged: z.array(PULL),
  skipped: z.array(PULL.extend({ reason: z.string() })),
  builtAt: z.string(),
});

export type LaneInfo = z.infer<typeof LANE_INFO>;

/** What the marker says: main's short commit and the merged pull requests. */
export type LaneSummary = {
  lane: string;
  mainSha: string;
  pulls: string;
  skipped: string;
  skippedCount: number;
};

/** A lane.json of this lane, or undefined for anything else. */
export function parseLaneInfo(
  value: unknown,
  lane: string
): LaneInfo | undefined {
  const parsed = LANE_INFO.safeParse(value);
  if (!parsed.success || parsed.data.lane !== lane) return undefined;
  return parsed.data;
}

const pullList = (pulls: readonly { number: number }[]) =>
  pulls.map((pull) => `#${pull.number}`).join(', ');

export function laneSummary(info: LaneInfo): LaneSummary {
  return {
    lane: info.lane,
    mainSha: info.main.sha.slice(0, 7),
    pulls: pullList(info.merged),
    skipped: pullList(info.skipped),
    skippedCount: info.skipped.length,
  };
}

let loading: Promise<LaneInfo | undefined> | undefined;

/** This lane's lane.json, read once per page; undefined where it is missing. */
export function loadLaneInfo(lane: string): Promise<LaneInfo | undefined> {
  loading ??= readLaneInfo(lane);
  return loading;
}

async function readLaneInfo(lane: string): Promise<LaneInfo | undefined> {
  try {
    const url = new URL(`${import.meta.env.BASE_URL}lane.json`, location.href);
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) return undefined;
    return parseLaneInfo(await response.json(), lane);
  } catch {
    // A page opened from disk, or a lane built by hand without lane.json.
    return undefined;
  }
}

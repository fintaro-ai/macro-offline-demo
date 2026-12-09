/**
 * The agents' plans of the "Find me leads" scenes, as pure data built from a
 * world's profile, and the helper that replays a plan on the session's clock.
 *
 * Why the plans take a profile: a `type` step carries the text that is typed,
 * and the session plans the keystrokes from it. The leads, subjects and
 * bodies differ per world (`profiles/`), so the scene files hand the builder
 * the profile of the booted kit and the typed text is exactly the draft text
 * of that world. Everything else (chip texts, waits, op order) is the same in
 * every world; chip texts name regions and activities only, never a company
 * or an industry.
 *
 * Timing: scouts and the qualifier only wait, so the moments a lead is found
 * are fixed. The writers type, so their end depends on the session's seeded
 * random source (`${scene}:${agent}:${run}`); Pavel therefore waits until the
 * slowest plausible writer is done (`draftsEndMs`, the maximum over a range
 * of run numbers and both languages) before he creates the database.
 */
import { createRng, planTyping } from '../live-edit/cadence';
import type {
  AgentSpec,
  AgentTimeline,
  EditOp,
  LiveLocale,
  LiveText,
  PlanStep,
} from '../live-edit/types';
import type { Lead, LeadOp, LeadProfile } from './types';

export type LeadHuntVariant = 'full' | 'lite';

/** The scene ids by variant: they seed the typing, so a plan is replayed with the right ones. */
export const LEAD_HUNT_SCENE_IDS: Record<LeadHuntVariant, string> = {
  full: 'lead-hunt',
  lite: 'lead-hunt-lite',
};

export const LEAD_HUNT_AGENTS: readonly AgentSpec[] = [
  { id: 'mara', name: 'Mara', color: 'blue', role: 'researcher' },
  { id: 'elias', name: 'Elias', color: 'violet', role: 'writer' },
  { id: 'pavel', name: 'Pavel', color: 'teal', role: 'editor' },
  { id: 'noor', name: 'Noor', color: 'green', role: 'researcher' },
  { id: 'tilda', name: 'Tilda', color: 'rose', role: 'writer' },
  { id: 'ines', name: 'Ines', color: 'orange', role: 'analyst' },
];

export const LEAD_HUNT_LITE_AGENTS: readonly AgentSpec[] = [
  { id: 'mara', name: 'Mara', color: 'blue', role: 'researcher' },
  { id: 'elias', name: 'Elias', color: 'violet', role: 'writer' },
  { id: 'pavel', name: 'Pavel', color: 'teal', role: 'editor' },
];

/** The ops the plans use (`LeadOp` kinds); the tests keep the plans to this list. */
export const LEAD_OP_KINDS = [
  'lead-show',
  'lead-note',
  'lead-found',
  'lead-score',
  'lead-draft-open',
  'lead-draft-done',
  'lead-db-create',
  'lead-db-row',
  'lead-close',
] as const satisfies readonly LeadOp['kind'][];

/** The first status of every agent: the chips appear together. */
const CHIPS_AT_MS = 2500;
/** A draft is opened at least this long after its lead was found. */
const OPEN_AFTER_FOUND_MS = 1200;
/** How many seeded runs the database wait covers (both languages each). */
const SEEDED_RUNS = 24;

type Timing = {
  /** Script milliseconds at which the scout of this lead finds it. */
  foundAt: Readonly<Record<number, number>>;
  /** When the writer opens its first draft. */
  writerFirstOpenAt: Readonly<Record<'elias' | 'tilda', number>>;
  /** Mara shows Mail at this moment. */
  mailAt: number;
  /** The qualifier's first score and the gap between two. */
  firstScoreAt: number;
  scoreGapMs: number;
  /** Pause between rows and after the closing message. */
  afterCloseMs: number;
  /**
   * The database is created this long after the last draft is done. The full
   * scene leaves a beat so the viewer sees the finished drafts before Mail gives
   * way to the database (browser gate: the database shows at 60-66 s, the closing
   * message at 76-86 s); the short scene goes straight on.
   */
  databaseAfterDraftsMs: number;
  /** Pace of the body: calm for prose, brisk where the scene must stay short. */
  bodyPace: 'calm' | 'brisk';
};

const FULL_TIMING: Timing = {
  foundAt: { 1: 6500, 2: 12000, 3: 17500, 4: 8000, 5: 13500, 6: 19000 },
  writerFirstOpenAt: { elias: 8500, tilda: 10000 },
  mailAt: 4000,
  firstScoreAt: 9000,
  scoreGapMs: 3200,
  afterCloseMs: 5500,
  databaseAfterDraftsMs: 9000,
  bodyPace: 'calm',
};

const LITE_TIMING: Timing = {
  foundAt: { 1: 4500, 2: 8000, 3: 11500 },
  writerFirstOpenAt: { elias: 6000, tilda: 0 },
  mailAt: 3000,
  firstScoreAt: 6000,
  scoreGapMs: 3500,
  afterCloseMs: 4000,
  databaseAfterDraftsMs: 1500,
  bodyPace: 'brisk',
};

const say = (de: string, en: string): LiveText => ({ de, en });

const op = (value: LeadOp): PlanStep => ({
  kind: 'op',
  op: value as EditOp,
});
const status = (text: LiveText): PlanStep => ({ kind: 'status', text });
const wait = (ms: number): PlanStep => ({ kind: 'wait', ms });

/** Builds a step list on an absolute clock: `until` waits for the missing time. */
function track() {
  const steps: PlanStep[] = [];
  let at = 0;
  return {
    steps,
    /** Script time reached so far (waits only; typing is not counted). */
    now: () => at,
    add(...next: PlanStep[]) {
      steps.push(...next);
    },
    wait(ms: number) {
      if (ms <= 0) return;
      steps.push(wait(ms));
      at += ms;
    },
    until(target: number) {
      if (target > at) this.wait(target - at);
    },
  };
}

/** The scout: finds its leads at fixed moments and hands them over. */
function scout(
  region: LiveText,
  leads: readonly number[],
  timing: Timing,
  options: { showMail: boolean; qualify: boolean }
): AgentTimeline['steps'] {
  const plan = track();
  plan.until(CHIPS_AT_MS);
  plan.add(status(region));

  if (options.showMail) {
    plan.until(timing.mailAt);
    plan.add(op({ kind: 'lead-show', surface: 'mail' }));
  }

  plan.add(
    status(say('prüft Branchenverzeichnisse', 'checks industry directories'))
  );

  leads.forEach((lead, index) => {
    plan.until(timing.foundAt[lead] ?? 0);
    plan.add(op({ kind: 'lead-found', lead }));
    if (options.qualify) {
      plan.wait(1200);
      plan.add(
        status(say('bewertet die Treffer', 'scores the matches')),
        op({ kind: 'lead-score', lead })
      );
    }
    if (index < leads.length - 1) {
      plan.add(
        status(say('prüft den nächsten Treffer', 'checks the next match'))
      );
    }
  });

  plan.add(
    status(
      say('übergibt an die Anschreiben', 'hands over to the outreach drafts')
    )
  );
  plan.wait(600);
  return plan.steps;
}

/** The qualifier: scores the found leads one after the other, in finding order. */
function qualifier(order: readonly number[], timing: Timing): PlanStep[] {
  const plan = track();
  plan.until(CHIPS_AT_MS);
  plan.add(
    status(say('wartet auf erste Treffer', 'waits for the first matches'))
  );
  plan.until(timing.firstScoreAt - 1000);
  plan.add(
    status(
      say('prüft die Treffer auf Passung', 'checks how well the matches fit')
    )
  );
  plan.until(timing.firstScoreAt);

  order.forEach((lead, index) => {
    if (index > 0) plan.wait(timing.scoreGapMs);
    plan.add(op({ kind: 'lead-score', lead }));
  });

  plan.add(status(say('Bewertung fertig', 'scoring done')));
  plan.wait(600);
  return plan.steps;
}

/** A writer: one draft per lead, opened after the lead was found, typed live. */
function writer(
  leads: readonly Lead[],
  firstOpenAt: number,
  timing: Timing
): PlanStep[] {
  const plan = track();
  plan.until(CHIPS_AT_MS);
  plan.add(status(say('bereitet Anschreiben vor', 'prepares the outreach')));

  leads.forEach((lead, index) => {
    const foundAt = timing.foundAt[lead.n] ?? 0;
    const earliest = foundAt + OPEN_AFTER_FOUND_MS;
    // Only the first draft waits on the clock; later ones follow the typing.
    if (index === 0) plan.until(Math.max(firstOpenAt, earliest));

    plan.add(
      status(say('schreibt ein Anschreiben', 'writes an outreach draft')),
      op({ kind: 'lead-draft-open', lead: lead.n }),
      { kind: 'move', position: { target: `draft:${lead.n}` } },
      {
        kind: 'type',
        target: `subject:${lead.n}`,
        text: lead.subject,
        pace: 'brisk',
        slips: false,
      },
      {
        kind: 'type',
        target: `body:${lead.n}`,
        text: lead.body,
        pace: timing.bodyPace,
        // Slips only in the first body, to keep the time.
        slips: index === 0,
      },
      op({ kind: 'lead-draft-done', lead: lead.n }),
      wait(900)
    );
  });
  return plan.steps;
}

/** The database agent: waits for the drafts, creates the database, fills it, closes. */
function databaseAgent(
  rows: readonly number[],
  waitBeforeCreateMs: number,
  afterCloseMs: number
): PlanStep[] {
  const steps: PlanStep[] = [
    wait(CHIPS_AT_MS),
    status(say('bereitet die Datenbank vor', 'prepares the database')),
    wait(waitBeforeCreateMs),
    status(say('legt die Datenbank an', 'creates the database')),
    op({ kind: 'lead-db-create' }),
    op({ kind: 'lead-show', surface: 'database' }),
    wait(1200),
    status(say('füllt die Datenbank', 'fills the database')),
  ];
  // The grid fills in lead order (1..6): the base cells, then the rest.
  for (const lead of rows) {
    steps.push(
      op({ kind: 'lead-db-row', lead, phase: 'base' }),
      wait(700),
      op({ kind: 'lead-db-row', lead, phase: 'rest' }),
      wait(1700)
    );
  }
  steps.push(
    status(say('fasst zusammen', 'sums up')),
    op({ kind: 'lead-close' }),
    wait(afterCloseMs)
  );
  return steps;
}

/** One step with the script time at which it runs on the session's clock. */
export type ScheduledStep = {
  /** Script milliseconds from the scene start (speed 1) at which the step runs. */
  at: number;
  step: PlanStep;
};

export type ReplayOptions = {
  sceneId: string;
  /** The session's run number: it seeds the typing. */
  runId: number;
  locale: LiveLocale;
};

/**
 * Replays a timeline the way `LiveEditSession` does: the same seed
 * (`scene:agent:run`), the same order of waits and keystrokes. Returns every
 * step with its script time, and the time the timeline ends at.
 */
export function replayTimeline(
  timeline: AgentTimeline,
  options: ReplayOptions
): { steps: ScheduledStep[]; endMs: number } {
  const rng = createRng(
    `${options.sceneId}:${timeline.agent}:${options.runId}`
  );
  const steps: ScheduledStep[] = [];
  let at = timeline.startDelayMs ?? 0;

  for (const step of timeline.steps) {
    if (step.kind === 'wait') {
      at += step.ms;
      continue;
    }
    steps.push({ at, step });
    if (step.kind !== 'type') continue;

    const ticks = planTyping(step.text[options.locale], {
      rng,
      pace: step.pace,
      slips: step.slips,
    });
    for (const tick of ticks) at += tick.delayMs;
    // The end of the typing: where the next step starts.
    steps.push({ at, step: { kind: 'wait', ms: 0 } });
  }
  return { steps, endMs: at };
}

/** The script time of the last `lead-draft-done` of these timelines in one replay. */
function lastDraftDone(
  timelines: readonly AgentTimeline[],
  options: ReplayOptions
): number {
  let last = 0;
  for (const timeline of timelines) {
    for (const { at, step } of replayTimeline(timeline, options).steps) {
      if (step.kind === 'op' && step.op.kind === 'lead-draft-done') {
        last = Math.max(last, at);
      }
    }
  }
  return last;
}

/** The slowest end of the writers over a range of run numbers and both languages. */
export function draftsEndMs(
  writers: readonly AgentTimeline[],
  sceneId: string
): number {
  let slowest = 0;
  for (const locale of ['de', 'en'] as const) {
    for (let runId = 1; runId <= SEEDED_RUNS; runId += 1) {
      slowest = Math.max(
        slowest,
        lastDraftDone(writers, { sceneId, runId, locale })
      );
    }
  }
  return slowest;
}

const plan = (agent: string, steps: PlanStep[]): AgentTimeline => ({
  agent,
  steps,
});

/**
 * The timelines of a variant for a world. `full`: six agents, six leads.
 * `lite`: three agents (Mara also qualifies), three leads. The list holds
 * every agent's plan; the scene's `demo-live-agents=n` picks who plays.
 */
export function buildLeadHuntTimelines(
  variant: LeadHuntVariant,
  profile: LeadProfile
): AgentTimeline[] {
  const lite = variant === 'lite';
  const timing = lite ? LITE_TIMING : FULL_TIMING;
  const leads = profile.leads.slice(0, lite ? 3 : 6);
  const lead = (n: number): Lead => {
    const found = leads.find((each) => each.n === n);
    if (!found) throw new Error(`lead-hunt: no lead ${n} in ${profile.id}`);
    return found;
  };
  const austria = leads.filter((each) => each.n <= 3);
  const abroad = leads.filter((each) => each.n > 3);

  const mara = plan(
    'mara',
    scout(
      say(
        'sucht in Österreich passende Unternehmen',
        'searches for matching companies in Austria'
      ),
      austria.map((each) => each.n),
      timing,
      { showMail: true, qualify: lite }
    )
  );
  const elias = plan(
    'elias',
    writer(
      austria.map((each) => lead(each.n)),
      timing.writerFirstOpenAt.elias,
      timing
    )
  );

  const writers = [elias];
  const sceneId = LEAD_HUNT_SCENE_IDS[variant];
  const scouts: AgentTimeline[] = [mara];
  const others: AgentTimeline[] = [];

  if (!lite) {
    scouts.push(
      plan(
        'noor',
        scout(
          say(
            'sucht in Deutschland und der Schweiz',
            'searches in Germany and Switzerland'
          ),
          abroad.map((each) => each.n),
          timing,
          { showMail: false, qualify: false }
        )
      )
    );
    const tilda = plan(
      'tilda',
      writer(abroad, timing.writerFirstOpenAt.tilda, timing)
    );
    writers.push(tilda);
    others.push(plan('ines', qualifier([1, 4, 2, 5, 3, 6], timing)));
    others.push(tilda);
  }

  // The database starts after the slowest writer, however the typing falls.
  const draftsEnd = draftsEndMs(writers, sceneId);
  const pavel = plan(
    'pavel',
    databaseAgent(
      leads.map((each) => each.n),
      Math.max(0, draftsEnd + timing.databaseAfterDraftsMs - CHIPS_AT_MS),
      timing.afterCloseMs
    )
  );

  // The scene's agent order: mara, elias, pavel, noor, tilda, ines.
  const byAgent = new Map(
    [...scouts, elias, pavel, ...others].map((each) => [each.agent, each])
  );
  const order = lite
    ? ['mara', 'elias', 'pavel']
    : ['mara', 'elias', 'pavel', 'noor', 'tilda', 'ines'];
  return order.flatMap((id) => {
    const found = byAgent.get(id);
    return found ? [found] : [];
  });
}

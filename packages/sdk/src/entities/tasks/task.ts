import type { SetPropertyValue } from '../../../generated/properties/types.gen';
import type {
  GetBatchPreviewResponse,
  PropertyInput,
} from '../../../generated/storage/types.gen';
import { MacroError, unwrap } from '../../utils';
import type { MacroClient } from '../../utils/client';
import { rejectUnknownOptions } from '../../utils/options';
import { Document } from '../documents/document';
import type { Initiative } from '../initiatives/initiative';
import type { Project } from '../projects/project';
import { entitySearch } from '../search/options';
import { Team } from '../teams/team';
import {
  type LogTimeOptions,
  logTime,
  type StartTimerOptions,
  startTimer,
  type TimeEntriesOptions,
  type TimerStart,
  timeEntries,
  timeLogged,
} from '../time/task-time';
import type { TimeEntry } from '../time/time-entry';
import { User } from '../users/user';

/**
 * System task property definitions and Status options. Values mirror
 * `SystemPropertyKey` and `StatusOption` in the backend's `system_properties`
 * crate.
 */
const ASSIGNEES_PROPERTY_ID = '00000001-0000-0000-0000-000000000001';
const STATUS_PROPERTY_ID = '00000001-0000-0000-0000-000000000002';
const PRIORITY_PROPERTY_ID = '00000001-0000-0000-0000-000000000003';
const DUE_DATE_PROPERTY_ID = '00000001-0000-0000-0000-000000000004';
const PROJECT_PROPERTY_ID = '00000001-0000-0000-0000-000000000014';
const START_DATE_PROPERTY_ID = '00000001-0000-0000-0000-000000000015';
const COMPLETED_STATUS_OPTION_ID = '00000001-0000-0000-0002-000000000004';

/** The most documents one `/documents/preview` request may name. */
const MAX_PREVIEW_TASKS = 500;

/** A task's Status, named as the app shows it. */
export type TaskStatus =
  | 'Not Started'
  | 'In Progress'
  | 'In Review'
  | 'Completed'
  | 'Canceled';

/** A task's Priority, named as the app shows it. */
export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

const STATUS_OPTION_IDS: Record<TaskStatus, string> = {
  'Not Started': '00000001-0000-0000-0002-000000000001',
  'In Progress': '00000001-0000-0000-0002-000000000002',
  'In Review': '00000001-0000-0000-0002-000000000003',
  Completed: COMPLETED_STATUS_OPTION_ID,
  Canceled: '00000001-0000-0000-0002-000000000005',
};

const PRIORITY_OPTION_IDS: Record<TaskPriority, string> = {
  Low: '00000001-0000-0000-0003-000000000001',
  Medium: '00000001-0000-0000-0003-000000000002',
  High: '00000001-0000-0000-0003-000000000003',
  Urgent: '00000001-0000-0000-0003-000000000004',
};

/**
 * Changes to a task's properties for {@link Task.update}. A key left out keeps
 * its current value; `null` clears it.
 */
export interface TaskUpdate {
  status?: TaskStatus;
  priority?: TaskPriority | null;
  dueDate?: Date | null;
  /** Replaces the assignees; `[]` leaves the task unassigned. */
  assignees?: User[];
  /** The initiative (shown as the task's Project in the app); `null` removes it. */
  initiative?: Initiative | null;
}

const TASK_UPDATE_KEYS = [
  'status',
  'priority',
  'dueDate',
  'assignees',
  'initiative',
] as const;

/** A task's name and state from one batched read, without its content. */
export interface TaskSummary {
  task: Task;
  name: string;
  owner: User;
  updatedAt?: string;
  completed: boolean;
}

/** The `owner/repo/pull/number` key of a GitHub pull request URL. */
function pullRequestKey(url: string): string {
  const match = url.match(
    /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/pull\/([1-9][0-9]*)\/?(?:[?#].*)?$/i,
  );
  if (!match) {
    throw new Error(
      `Expected a GitHub pull request URL like https://github.com/owner/repo/pull/1, got ${url}`,
    );
  }
  return `${match[1]}/${match[2]}/pull/${match[3]}`;
}

/** An existing task that looks like the same work as a proposed one. */
export interface SimilarTask {
  /** The existing task. */
  task: Task;
  /** The existing task's name. */
  name: string;
  /** Cosine similarity of the two tasks' embeddings, from 0 to 1. */
  similarity: number;
}

/**
 * A Macro task: a document with sub-type `task`, so every `Document` method
 * works on it, including `content` and `edit` for its body. Inherits the full
 * document surface ({@link Document.rename}, move, delete, restore, events)
 * and adds task-specific state.
 */
export class Task extends Document {
  /** A handle to a task by document id. Details load on first access. */
  static byId(client: MacroClient, id: string): Task {
    return new Task(client, id);
  }

  /**
   * Create a task, with its initiative, assignees, start and due dates,
   * priority and status in the same request. The task starts Not Started
   * unless `status` says otherwise.
   */
  static async create(
    client: MacroClient,
    opts: {
      name: string;
      markdown?: string;
      /** Folder the task document is filed in; unrelated to `initiative`. */
      project?: Project;
      /** The initiative (shown as the task's Project in the app) it belongs to. */
      initiative?: Initiative;
      /** Assignees; defaults to the creator. Pass `[]` to leave it unassigned. */
      assignees?: User[];
      /** The day the task is due, kept as a whole day. */
      dueDate?: Date;
      priority?: TaskPriority;
      /** Defaults to Not Started. */
      status?: TaskStatus;
      /**
       * The day work on the task starts, kept as a whole day. A start after
       * `dueDate` is saved as the due date.
       */
      startDate?: Date;
      /**
       * Keeps the time of day of `startDate` and `dueDate`, making each an
       * exact moment (a 2 to 4 PM block) instead of a whole day. A time the
       * person gives is in their time zone unless they name another: build the
       * Date with that zone's UTC offset on that date.
       */
      withTimes?: boolean;
      /** Scopes the team task number; may be omitted when the creator belongs to exactly one team. */
      team?: Team;
      /** Defaults to team sharing, or private when the session cannot share. */
      shareWithTeam?: boolean;
    },
  ): Promise<Task> {
    if (typeof opts !== 'object' || opts === null)
      throw new MacroError(
        'tasks.create takes an options object, { name, markdown, ... }.',
      );
    rejectUnknownOptions('tasks.create', opts, {
      name: true,
      markdown: true,
      project: true,
      initiative: true,
      assignees: true,
      dueDate: true,
      priority: true,
      status: true,
      startDate: true,
      withTimes: true,
      team: true,
      shareWithTeam: true,
    });
    if (typeof opts.name !== 'string' || !opts.name.trim())
      throw new MacroError('tasks.create needs `name`, the task title.');
    const name = opts.name;
    const { documentId } = unwrap(
      await client.storage.createTaskHandler({
        body: {
          taskName: name,
          markdown: opts.markdown ?? null,
          projectId: opts.project?.id ?? null,
          teamId: opts.team?.id ?? null,
          shareWithTeam: opts.shareWithTeam,
          propertyValues: await initialProperties(client, opts),
        },
      }),
    );
    return new Task(client, documentId).withListed({ documentName: name });
  }

  /**
   * Names and state of many tasks in one request per 500, in the order given.
   * Tasks that no longer exist or that the caller cannot view are left out.
   */
  static async summaries(
    client: MacroClient,
    tasks: Task[],
  ): Promise<TaskSummary[]> {
    const previews: GetBatchPreviewResponse['previews'] = [];
    for (let start = 0; start < tasks.length; start += MAX_PREVIEW_TASKS) {
      const batch = tasks.slice(start, start + MAX_PREVIEW_TASKS);
      const response = unwrap(
        await client.storage.getBatchPreviewHandler({
          body: { document_ids: batch.map((task) => task.id) },
        }),
      );
      previews.push(...response.previews);
    }
    const found = new Map(
      previews.flatMap((preview) =>
        preview.type === 'access' ? [[preview.document_id, preview]] : [],
      ),
    );
    return tasks.flatMap((task) => {
      const preview = found.get(task.id);
      if (!preview) return [];
      return [
        {
          task,
          name: preview.document_name,
          owner: User.byId(client, preview.owner),
          updatedAt: preview.updated_at ?? undefined,
          completed:
            preview.sub_type?.type === 'task' && preview.sub_type.is_completed,
        },
      ];
    });
  }

  /**
   * Existing tasks of the caller or their team that look like the same work
   * as a task with this title and body, most similar first. Creates and
   * changes nothing; check it before creating a task.
   */
  static async findSimilar(
    client: MacroClient,
    opts: { title: string; body?: string },
  ): Promise<SimilarTask[]> {
    if (typeof opts !== 'object' || opts === null)
      throw new MacroError(
        'tasks.findSimilar takes an options object, { title, body }.',
      );
    rejectUnknownOptions('tasks.findSimilar', opts, {
      title: true,
      body: true,
    });
    if (typeof opts.title !== 'string' || !opts.title.trim())
      throw new MacroError(
        'tasks.findSimilar needs `title`, the title of the task you would create.',
      );
    const { results } = unwrap(
      await client.storage.taskSimilaritySearchHandler({
        body: { taskName: opts.title, markdown: opts.body ?? null },
      }),
    );
    return results.map((result) => ({
      task: new Task(client, result.taskId),
      name: result.taskName,
      similarity: result.vectorScore,
    }));
  }

  /**
   * The tasks the GitHub pull request at `url` references (as `MACRO-<id>` in
   * its text, branch, or comments), oldest link first. Empty when the caller
   * cannot see the pull request; tasks the caller cannot open still appear.
   */
  static async forPullRequest(
    client: MacroClient,
    url: string,
  ): Promise<Task[]> {
    const githubKey = pullRequestKey(url);
    const { pullRequests } = unwrap(
      await client.storage.getGithubPullRequestTasks({
        body: { githubKeys: [githubKey] },
      }),
    );
    return (pullRequests[0]?.taskIds ?? []).map((id) => new Task(client, id));
  }

  /**
   * Change the task's status, priority, due date, assignees or initiative in
   * place. A key left out keeps its current value; `null` clears it. Change
   * the name with `rename` and the body with `edit`.
   *
   * @write
   * @idempotent
   */
  async update(changes: TaskUpdate): Promise<void> {
    const unknown = Object.keys(changes).filter(
      (key) => !(TASK_UPDATE_KEYS as readonly string[]).includes(key),
    );
    if (unknown.length > 0) {
      throw new Error(
        `Unknown task update ${unknown.join(', ')}; expected ${TASK_UPDATE_KEYS.join(', ')}`,
      );
    }
    const values = propertyValues(changes);
    if (values.length === 0) {
      throw new Error(
        `Task.update needs at least one of ${TASK_UPDATE_KEYS.join(', ')}`,
      );
    }
    for (const { propertyId, value } of values) {
      unwrap(
        await this.client.properties.setEntityProperty({
          path: { ...this.propertyReference(), property_id: propertyId },
          body: { value },
        }),
      );
    }
  }

  /**
   * Whether the task is completed (its Status property is "Completed");
   * `undefined` if the document is not a task.
   *
   * @readonly
   */
  async completed(): Promise<boolean | undefined> {
    const { subType } = await this.detail.get();
    if (subType !== 'task') return undefined;
    const properties = await this.properties();
    const value = properties.find(
      (p) => p.definition.id === STATUS_PROPERTY_ID,
    )?.value;
    return (
      value?.type === 'SelectOption' &&
      value.value.includes(COMPLETED_STATUS_OPTION_ID)
    );
  }

  /**
   * The task's team slug, such as `DB-245`, the short name to put in git
   * branch names. It is the slug of the team the task is numbered in, then
   * the task's number in that team; `documents.byTeamSlug` resolves a slug of
   * the caller's current team back to its task. `undefined` when the task has
   * no team number, or that team is not one of the caller's. `branchName()`
   * suggests a whole branch name, but takes its prefix from the caller's first
   * team, so it can differ from this slug.
   *
   * @readonly
   */
  async slug(): Promise<string | undefined> {
    const { teamId, teamTaskId } = await this.detail.get();
    if (!teamId || !teamTaskId) return undefined;

    const teams = await Team.list(this.client);
    const taskTeam = teams.find((team) => team.id === teamId);
    if (!taskTeam) return undefined;

    return `${await taskTeam.slug()}-${teamTaskId}`;
  }

  /**
   * Log time you spent on this task, as yourself; needs edit access, and an
   * entry is at most 24 hours. `date` is the day in your own calendar
   * (`YYYY-MM-DD`, today in UTC when omitted). The task's Time logged grows by
   * `minutes`.
   *
   * @example
   * await task.logTime({ minutes: 90, date: '2026-11-20', note: 'Review' });
   *
   * @write
   */
  logTime(opts: LogTimeOptions): Promise<TimeEntry> {
    return logTime(this.client, this, opts);
  }

  /**
   * Everyone's time entries on this task, newest day first, auto-paginated;
   * `maxItems` caps the total.
   *
   * @readonly
   */
  timeEntries(opts?: TimeEntriesOptions): AsyncGenerator<TimeEntry> {
    return timeEntries(this.client, this, opts);
  }

  /**
   * The task's Time logged: the minutes of all its entries.
   *
   * @readonly
   */
  timeLogged(): Promise<number> {
    return timeLogged(this.client, this);
  }

  /**
   * Start your timer on this task, first stopping and saving any timer you
   * have running, on this task too (`stopped`); check `macro.time.timer()`
   * first. Needs edit access. A running timer past 8 hours throws
   * `TimerOverLimitError` instead, naming that timer to resolve first.
   *
   * @write
   */
  startTimer(opts?: StartTimerOptions): Promise<TimerStart> {
    return startTimer(this.client, this, opts);
  }

  /**
   * The task's URL in the Macro web app.
   *
   * @readonly
   */
  override webUrl(): string {
    return `${this.client.webAppUrl}/app/task/${this.id}`;
  }

  protected override get mentionBlockName(): string {
    return 'task';
  }

  /** Search tasks by name and content, most relevant first, auto-paginated; `maxItems` caps the total. */
  static search = entitySearch({
    filters: { document_filters: { sub_types: ['task'], task_filters: {} } },
    type: 'document',
    make: (client, hit) => new Task(client, hit.document_id),
  });
}

/**
 * Property values for a new task, or `null` to keep the service's defaults
 * (creator assigned, Not Started). Sending any value replaces those defaults,
 * so the defaults are spelled out here.
 */
function dateValue(date: Date, withTime: boolean | undefined) {
  return {
    type: 'date' as const,
    value: date.toISOString(),
    ...(withTime ? { has_time: true } : {}),
  };
}

async function initialProperties(
  client: MacroClient,
  opts: Parameters<typeof Task.create>[1],
): Promise<PropertyInput[] | null> {
  if (
    !opts.initiative &&
    !opts.assignees &&
    !opts.dueDate &&
    !opts.startDate &&
    !opts.priority &&
    !opts.status
  )
    return null;
  const assignees = opts.assignees ?? [await User.me(client)];
  const values = propertyValues(
    {
      status: opts.status ?? 'Not Started',
      assignees,
      initiative: opts.initiative,
      dueDate: opts.dueDate,
      startDate: opts.startDate,
      priority: opts.priority,
    },
    opts.withTimes,
  );
  // Leaving the assignee value out is how a new task stays unassigned.
  return values.filter(
    (input) =>
      input.propertyId !== ASSIGNEES_PROPERTY_ID || assignees.length > 0,
  ) as PropertyInput[];
}

/** The option id for a named choice, refusing names the property doesn't have. */
function optionId<K extends string>(
  ids: Record<K, string>,
  name: K,
  property: string,
): string {
  const id = Object.hasOwn(ids, name) ? ids[name] : undefined;
  if (!id) {
    throw new Error(
      `Unknown task ${property} "${name}"; expected one of ${Object.keys(ids).join(', ')}`,
    );
  }
  return id;
}

/**
 * Property values for the keys present in `changes`, in a stable order.
 * `null` becomes a cleared value.
 */
function propertyValues(
  changes: TaskUpdate & { startDate?: Date },
  withTimes?: boolean,
): { propertyId: string; value: SetPropertyValue | null }[] {
  const values: { propertyId: string; value: SetPropertyValue | null }[] = [];
  if (changes.status !== undefined) {
    values.push({
      propertyId: STATUS_PROPERTY_ID,
      value: {
        type: 'select_option',
        option_id: optionId(STATUS_OPTION_IDS, changes.status, 'status'),
      },
    });
  }
  if (changes.assignees !== undefined) {
    values.push({
      propertyId: ASSIGNEES_PROPERTY_ID,
      value: {
        type: 'multi_entity_reference',
        references: changes.assignees.map((user) => ({
          entity_id: user.id,
          entity_type: 'USER',
        })),
      },
    });
  }
  if (changes.initiative !== undefined) {
    values.push({
      propertyId: PROJECT_PROPERTY_ID,
      value: changes.initiative && {
        type: 'entity_reference',
        reference: {
          entity_id: changes.initiative.id,
          entity_type: 'INITIATIVE',
        },
      },
    });
  }
  if (changes.dueDate !== undefined) {
    values.push({
      propertyId: DUE_DATE_PROPERTY_ID,
      value: changes.dueDate && dateValue(changes.dueDate, withTimes),
    });
  }
  if (changes.priority !== undefined) {
    values.push({
      propertyId: PRIORITY_PROPERTY_ID,
      value: changes.priority && {
        type: 'select_option',
        option_id: optionId(PRIORITY_OPTION_IDS, changes.priority, 'priority'),
      },
    });
  }
  if (changes.startDate) {
    values.push({
      propertyId: START_DATE_PROPERTY_ID,
      value: dateValue(changes.startDate, withTimes),
    });
  }
  return values;
}

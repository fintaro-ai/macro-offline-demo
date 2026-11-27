import { MacroApiError, unwrap } from '../../utils';
import type { MacroClient } from '../../utils/client';
import { Document } from '../documents/document';
import type { Initiative } from '../initiatives/initiative';
import type { Project } from '../projects/project';
import type { SearchOpts } from '../search/options';
import type { Team } from '../teams/team';
import type { User } from '../users/user';
import {
  type SimilarTask,
  Task,
  type TaskPriority,
  type TaskStatus,
  type TaskSummary,
} from './task';

/** The team task standard returned by {@link TaskNamespace.standard}. */
export interface TaskStandard {
  /** The skill document holding the standard; `content()` rereads it. */
  skill: Document;
  /** The skill's name. */
  name: string;
  /** The skill's complete markdown instructions. */
  markdown: string;
}

/**
 * Tasks: one `create` call sets initiative, assignees, due date, priority and
 * status, and `task.update` changes them later; one `summaries` call reads
 * many names (`name()` loads each whole document).
 * Creating a task needs only what the request states; don't research what it
 * describes unless asked.
 *
 * @routing Use when creating, assigning or updating tasks, or reporting on tasks such as open or overdue ones; not reminders, which are routines.
 *
 * @agent
 * Never edit, merge or delete the tasks `findSimilar` matches unless the user asks.
 * In an agent session, return `task.toMention().tag` from ExecuteCode and paste
 * the returned tag into your reply to link a created task. The chip uses the
 * created document UUID. Keep this result if an optional
 * `execution.views.present(view)` call throws: handle the preview error separately
 * and do not repeat a successful create.
 */
export class TaskNamespace {
  constructor(private readonly client: MacroClient) {}

  /** A handle to a task by document id. Details load on first access. */
  byId(id: string): Task {
    return Task.byId(this.client, id);
  }

  /**
   * Create a task, with its initiative, assignees, due date, priority and
   * status in the same request. The task starts Not Started unless `status`
   * says otherwise.
   *
   * @write
   */
  create(opts: {
    name: string;
    markdown?: string;
    /** Folder the task document is filed in; unrelated to `initiative`. */
    project?: Project;
    /** The initiative (shown as the task's Project in the app) it belongs to. */
    initiative?: Initiative;
    /** Assignees; defaults to the creator. Pass `[]` to leave it unassigned. */
    assignees?: User[];
    dueDate?: Date;
    priority?: TaskPriority;
    /** Defaults to Not Started. */
    status?: TaskStatus;
    /** Scopes the team task number; may be omitted when the creator belongs to exactly one team. */
    team?: Team;
    /** Defaults to true. */
    shareWithTeam?: boolean;
  }): Promise<Task> {
    return Task.create(this.client, opts);
  }

  /**
   * Your team's task standard: the skill a team admin picked for how tasks
   * are written, with its instructions. Call it before creating or changing
   * tasks, and make each task follow the returned `markdown`. `null` when
   * you have no team, the team has no standard, or you cannot read its skill.
   *
   * ```js
   * const standard = await macro.tasks.standard();
   * // follow standard.markdown when it is not null
   * ```
   *
   * @readonly
   */
  async standard(): Promise<TaskStandard | null> {
    const { skill } = unwrap(await this.client.auth.getTeamTaskStandard());
    if (!skill) {
      return null;
    }
    let markdown: string;
    try {
      ({ content: markdown } = unwrap(
        await this.client.cognition.readSkill({
          path: { id: skill.documentId },
        }),
      ));
    } catch (error) {
      // The skill is not shared with this user, or is no longer a skill.
      if (
        error instanceof MacroApiError &&
        [400, 403, 404].includes(error.status)
      ) {
        return null;
      }
      throw error;
    }
    return {
      skill: Document.byId(this.client, skill.documentId),
      name: skill.name,
      markdown,
    };
  }

  /**
   * Names and state of many tasks in one request per 500, in the order given.
   * Tasks that no longer exist or that the caller cannot view are left out.
   *
   * @readonly
   */
  summaries(tasks: Task[]): Promise<TaskSummary[]> {
    return Task.summaries(this.client, tasks);
  }

  /**
   * Existing tasks like a task with this `title` and `body` (not `create`'s
   * `name` and `markdown`), yours or your team's, most similar first. Call it
   * in the same program as `create`: create only when nothing is a likely
   * duplicate, and otherwise return the matches and ask the user instead of
   * creating.
   *
   * @readonly
   */
  findSimilar(opts: { title: string; body?: string }): Promise<SimilarTask[]> {
    return Task.findSimilar(this.client, opts);
  }

  /**
   * The tasks the GitHub pull request at `url` references, oldest link first.
   *
   * @readonly
   */
  forPullRequest(url: string): Promise<Task[]> {
    return Task.forPullRequest(this.client, url);
  }

  /**
   * Search tasks by name and content, most relevant first, auto-paginated; `maxItems` caps the total.
   *
   * @readonly
   */
  search(query: string, opts?: SearchOpts): AsyncGenerator<Task> {
    return Task.search(this.client, query, opts);
  }
}

/**
 * The agent team's real parts: which editor adapter plays each file, how a
 * file is told to be on screen, and the board. `adapters/index.ts` loads this
 * module only when the team scene starts, so the plain page carries none of
 * it; `team-adapter.ts` and its tests take the same shape of dependencies.
 */
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { match } from 'ts-pattern';
import { publishDraftPatches } from '../../../lead-hunt/email-surface';
import { getDemoStore } from '../../../store/current';
import { editorHolding, showRoute, waitFor } from '../../adapters/dom';
import { atSpeed } from '../../cadence';
import { liveCodeSurfaceMounted } from '../../code-bridge';
import { liveEditSession } from '../../live';
import type { SessionSnapshot } from '../../session';
import { type AdapterEnv, type EditorAdapter, pickText } from '../../types';
import { createMailDraftAdapter, domRowRect } from './mail-draft';
import type { TeamDeps } from './team-adapter';
import type { TeamPart } from './team-parts';

const ROW_TIMEOUT_MS = 30_000;

/** How long, in script milliseconds, the task list's ticker lets a finished file sit before it ticks it off. */
const TICK_SETTLE_MS = 1800;

/** Whether the agent is done, or does not play in this run (a run with fewer agents). */
function agentDone(snapshot: SessionSnapshot, agentId: string): boolean {
  const agent = snapshot.agents.find((each) => each.id === agentId);
  return !agent || agent.activity === 'done';
}

/**
 * Resolves when the agent who writes `part` is done: at once when it is, else
 * when the session says so, plus a short settle. Resolves when `signal`
 * aborts, so a stopped run never leaves it hanging.
 */
function whenDone(part: TeamPart, signal: AbortSignal): Promise<void> {
  const session = liveEditSession();
  if (agentDone(session.snapshot(), part.agent)) return Promise.resolve();
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      unsubscribe();
      signal.removeEventListener('abort', finish);
      if (timer !== undefined) clearTimeout(timer);
      resolve();
    };
    const unsubscribe = session.subscribe((snapshot) => {
      if (timer !== undefined || !agentDone(snapshot, part.agent)) return;
      timer = setTimeout(finish, atSpeed(TICK_SETTLE_MS, snapshot.speed));
    });
    signal.addEventListener('abort', finish);
    if (signal.aborted) finish();
  });
}

async function makePartAdapter(part: TeamPart): Promise<EditorAdapter> {
  return match(part.kind)
    .with('markdown', async () => {
      const { createMarkdownAdapter } = await import('../../adapters/markdown');
      return createMarkdownAdapter();
    })
    .with('sheet', async () => {
      const { createSheetAdapter } = await import('../../adapters/sheet');
      return createSheetAdapter();
    })
    .with('html', async () => {
      const [{ createTextFileAdapter }, { realTextFileDeps }] =
        await Promise.all([
          import('../../adapters/text-file'),
          import('../../adapters/text-file-deps'),
        ]);
      return createTextFileAdapter('html', realTextFileDeps());
    })
    .with('mail', async () =>
      createMailDraftAdapter({
        store: getDemoStore,
        onWritten: publishDraftPatches,
        showRoute,
        rowRect: domRowRect,
        rowShown: async (threadId, signal) => {
          await waitFor(() => domRowRect(threadId), {
            signal,
            timeoutMs: ROW_TIMEOUT_MS,
          });
        },
      })
    )
    .exhaustive();
}

/**
 * Whether the part's file is on screen: the only place its agent's cursor is
 * right. The mail draft's box cursor already follows its Drafts row, which is
 * not found while the list is away, so it is always "shown".
 */
function isShown(part: TeamPart, env: AdapterEnv): boolean {
  return match(part.kind)
    .with(
      'markdown',
      () => editorHolding(pickText(part.file.name, env.locale)) !== undefined
    )
    .with('sheet', () => document.querySelector('[data-address]') !== null)
    .with('html', () => liveCodeSurfaceMounted(part.file.id))
    .with('mail', () => true)
    .exhaustive();
}

export function realTeamDeps(): TeamDeps {
  return {
    makePartAdapter,
    isShown,
    whenDone,
    mountBoard: async () => (await import('./board-mount')).mountTeamBoard(),
    onOpenFailed: (part) => {
      const locale = getDemoStore().locale === 'de' ? 'de' : 'en';
      toast.failure(
        t('demoLiveTeam.openFailed', { file: pickText(part.file.name, locale) })
      );
    },
  };
}

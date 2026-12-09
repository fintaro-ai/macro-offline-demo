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
import { liveCodeSurfaceMounted } from '../../code-bridge';
import { type AdapterEnv, type EditorAdapter, pickText } from '../../types';
import { createMailDraftAdapter, domRowRect } from './mail-draft';
import type { TeamDeps } from './team-adapter';
import type { TeamPart } from './team-parts';

const ROW_TIMEOUT_MS = 30_000;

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
    mountBoard: async () => (await import('./board-mount')).mountTeamBoard(),
    onOpenFailed: (part) => {
      const locale = getDemoStore().locale === 'de' ? 'de' : 'en';
      toast.failure(
        t('demoLiveTeam.openFailed', { file: pickText(part.file.name, locale) })
      );
    },
  };
}

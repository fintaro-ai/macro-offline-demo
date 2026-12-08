import { HomeAgentComposer } from '@app/features/home/home-agent-composer';
import { HomeSectionBoundary } from '@app/features/home/home-section-boundary';
import { useSuggestionsFlag } from '@app/features/suggestions/use-suggestions-flag';
import { t } from '@app/lib/i18n';
import { TraceFlow } from '@app/observability/flow';
import { DebugSuspense } from '@channel/DebugSuspense';
import { DragDropWrapper } from '@core/component/AI/component/DragDrop';
import { ChatInputProvider } from '@core/component/AI/context';
import { lazyNamed } from '@core/util/lazyNamed';
import { isRealNamePart, useOwnUserName } from '@queries/auth/user-name-self';
import { createSignal, onCleanup, Show } from 'solid-js';
import { match } from 'ts-pattern';

const HomePriorities = lazyNamed(
  () => import('@app/features/suggestions/home-priorities'),
  'HomePriorities'
);

const MINUTE_MS = 60_000;

/** Morning until 11, day until 18, evening after. */
function partOfDay(hour: number): 'morning' | 'day' | 'evening' {
  if (hour < 11) return 'morning';
  if (hour < 18) return 'day';
  return 'evening';
}

function useGreeting() {
  const userName = useOwnUserName();
  const [hour, setHour] = createSignal(new Date().getHours());
  const clock = setInterval(() => setHour(new Date().getHours()), MINUTE_MS);
  onCleanup(() => clearInterval(clock));
  return () => {
    const name = userName();
    const full = [name?.first_name, name?.last_name]
      .filter((part) => isRealNamePart(part))
      .join(' ');
    if (!full) return t('workspaceShell.homeGreetingFallback');
    return match(partOfDay(hour()))
      .with('morning', () => t('workspaceShell.homeMorning', { name: full }))
      .with('day', () => t('workspaceShell.homeDay', { name: full }))
      .with('evening', () => t('workspaceShell.homeEvening', { name: full }))
      .exhaustive();
  };
}

/**
 * The shell's start page in Home's place while nothing is open beside it: the
 * greeting, the agent composer, and today with the top priorities on glass.
 * Anything it opens (a started conversation, an event, a priority) shows in
 * Home's own detail pane, so Home's flows stay as they are.
 */
export function WorkspaceHomeStart() {
  const greeting = useGreeting();
  const suggestions = useSuggestionsFlag();
  return (
    <TraceFlow name="workspace_shell.home_start">
      <ChatInputProvider>
        <DragDropWrapper class="relative min-h-0 min-w-0 flex-1 overflow-y-auto px-8">
          <div
            data-workspace-home
            class="mx-auto flex w-full max-w-[1040px] min-w-0 flex-col gap-6 pt-10 pb-16"
          >
            <header class="flex flex-col gap-1">
              <h1 class="text-[2.6rem] leading-tight font-semibold tracking-[-0.045em] text-ink">
                {greeting()}
              </h1>
              <p class="workspace-muted text-base">
                {t('workspaceShell.homeOverview')}
              </p>
            </header>
            <section class="workspace-glass min-w-0 p-4">
              <DebugSuspense
                name="WorkspaceHome.agent-composer"
                fallback={<div class="min-h-24" />}
              >
                <HomeAgentComposer autoFocus={false} />
              </DebugSuspense>
            </section>
            <Show when={suggestions()}>
              <section class="workspace-glass min-w-0 px-6 pt-5 pb-6">
                <HomeSectionBoundary title="priorities" fallback={null}>
                  <HomePriorities />
                </HomeSectionBoundary>
              </section>
            </Show>
          </div>
        </DragDropWrapper>
      </ChatInputProvider>
    </TraceFlow>
  );
}

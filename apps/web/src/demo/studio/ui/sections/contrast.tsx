import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { Button } from '@ui';
import { createMemo, For, Show } from 'solid-js';
import { contrastMatrix, fixAllPairs, fixPair } from '../../engine';
import type { BrandKit, ColorHex, ThemeMode } from '../../engine/types';
import { ContrastTable } from '../components/contrast-table';
import { EditNotice } from '../components/edit-notice';
import { PairChecker } from '../components/pair-checker';
import { StudioPage, StudioSection } from '../components/studio-page';
import { useStudioUi } from '../context';
import { modeLabel, THEME_TOKENS } from '../labels';
import { sectionById } from '../section-list';
import { changedTokens, countsAsFailing, withTheme } from '../theme-edits';

const MODES: readonly ThemeMode[] = ['light', 'dark'];

/** The kit's colors, as quick picks in the pair checker. */
function themeSwatches(kit: BrandKit): ColorHex[] {
  return [
    ...new Set(
      MODES.flatMap((mode) =>
        THEME_TOKENS.map((token) => kit.themes[mode][token])
      )
    ),
  ];
}

/** The live contrast matrix of the applied kit, light and dark, and a pair checker. */
export function ContrastSection() {
  const ui = useStudioUi();
  const section = sectionById('contrast');
  const kit = () => ui.kit();
  const matrix = createMemo(() => ({
    light: contrastMatrix(kit().themes.light),
    dark: contrastMatrix(kit().themes.dark),
  }));
  const failing = (mode: ThemeMode) =>
    matrix()[mode].filter(countsAsFailing).length;

  const fixOne = (mode: ThemeMode, pairId: string) =>
    ui.edit((current) =>
      withTheme(current, mode, fixPair(current.themes[mode], pairId))
    );

  const fixAll = (mode: ThemeMode) => {
    const before = kit().themes[mode];
    const after = fixAllPairs(before);
    const count = changedTokens(before, after);
    if (count === 0) {
      toast.success(t('brandingStudio.nothingToFix'));
      return;
    }
    ui.edit((current) => withTheme(current, mode, after));
    toast.success(t('brandingStudio.fixedCount', { count }));
  };

  return (
    <StudioPage title={section.label} description={section.description}>
      <EditNotice />
      <StudioSection
        title={t('brandingStudio.contrastMatrix')}
        description={t('brandingStudio.contrastMatrixHint')}
      >
        <div class="grid gap-4 @[960px]/studio:grid-cols-2">
          <For each={MODES}>
            {(mode) => (
              <section
                aria-label={modeLabel(mode)}
                class="flex min-w-0 flex-col rounded-xl border border-edge-muted bg-panel"
              >
                <header class="flex flex-wrap items-center justify-between gap-2 border-b border-edge-muted px-3 py-2.5">
                  <h3 class="text-sm font-medium text-ink">
                    {modeLabel(mode)}
                  </h3>
                  <span class="flex items-center gap-2">
                    <span
                      class={
                        failing(mode) > 0
                          ? 'text-xs text-failure-ink'
                          : 'text-xs text-success-ink'
                      }
                      data-failing={failing(mode)}
                    >
                      <Show
                        when={failing(mode) > 0}
                        fallback={t('brandingStudio.allPass')}
                      >
                        {t('brandingStudio.failingCount', {
                          count: failing(mode),
                        })}
                      </Show>
                    </span>
                    <Button
                      size="xs"
                      variant="primary"
                      disabled={!ui.editable() || failing(mode) === 0}
                      aria-label={t('brandingStudio.fixAllMode', {
                        mode: modeLabel(mode),
                      })}
                      onClick={() => fixAll(mode)}
                    >
                      {t('brandingStudio.fixAll')}
                    </Button>
                  </span>
                </header>
                <div class="overflow-x-auto">
                  <ContrastTable
                    mode={mode}
                    entries={matrix()[mode]}
                    disabled={!ui.editable()}
                    onFix={(pairId) => fixOne(mode, pairId)}
                  />
                </div>
              </section>
            )}
          </For>
        </div>
      </StudioSection>

      <StudioSection
        title={t('brandingStudio.pairChecker')}
        description={t('brandingStudio.pairCheckerHint')}
      >
        <PairChecker
          initialForeground={kit().themes.light.textMuted}
          initialBackground={kit().themes.light.background}
          swatches={themeSwatches(kit())}
        />
      </StudioSection>
    </StudioPage>
  );
}

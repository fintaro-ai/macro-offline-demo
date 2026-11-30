import { t } from '@app/lib/i18n';
import CheckIcon from '@icon/system/regular/check.svg';
import { Badge, Button, cn } from '@ui';
import { For, Show } from 'solid-js';
import { type ContrastEntry, formatRatio } from '../../engine';
import type { ThemeMode } from '../../engine/types';
import { modeLabel, pairLabel, usageLabel } from '../labels';

/** The level a pair reaches, as the AA / AAA / Fails badge. */
export function LevelBadge(props: { level: ContrastEntry['level'] }) {
  return (
    <Show
      when={props.level !== 'fail'}
      fallback={
        <span class="inline-flex h-5 shrink-0 items-center rounded-full bg-failure-bg px-2 text-xs font-medium text-failure-ink">
          {t('brandingStudio.levelFail')}
        </span>
      }
    >
      <Badge
        size="xs"
        variant={props.level === 'aaa' ? 'success' : 'secondary'}
      >
        {props.level === 'aaa'
          ? t('brandingStudio.levelAaa')
          : t('brandingStudio.levelAa')}
      </Badge>
    </Show>
  );
}

/** "Aa" in the pair's colors, at the size the pair is checked for. */
export function PairSample(props: {
  foreground: string;
  background: string;
  class?: string;
}) {
  return (
    <span
      aria-hidden="true"
      class={cn(
        'flex h-8 w-12 shrink-0 items-center justify-center rounded-md border border-ink/10 text-sm font-semibold',
        props.class
      )}
      style={{ color: props.foreground, background: props.background }}
    >
      Aa
    </span>
  );
}

/**
 * One appearance's contrast matrix: every pair with its sample, WCAG ratio,
 * level, APCA Lc and, for a failing pair, the one-click fix.
 */
export function ContrastTable(props: {
  mode: ThemeMode;
  entries: readonly ContrastEntry[];
  /** Only failing pairs (the phone view's default). */
  failingOnly?: boolean;
  disabled?: boolean;
  onFix?: (pairId: string) => void;
}) {
  const rows = () =>
    props.failingOnly
      ? props.entries.filter(
          (entry) => entry.level === 'fail' && entry.usage !== 'decorative'
        )
      : props.entries;

  return (
    <table
      aria-label={t('brandingStudio.contrastMatrixMode', {
        mode: modeLabel(props.mode),
      })}
      class="w-full border-separate border-spacing-0 text-sm"
    >
      <thead class="sr-only">
        <tr>
          <th scope="col">{t('brandingStudio.contrastSample')}</th>
          <th scope="col">{t('brandingStudio.contrastPair')}</th>
          <th scope="col">{t('brandingStudio.contrastRatio')}</th>
          <th scope="col">{t('brandingStudio.contrastLevel')}</th>
          <th scope="col">{t('brandingStudio.contrastApca')}</th>
          <th scope="col">{t('brandingStudio.fix')}</th>
        </tr>
      </thead>
      <tbody>
        <For each={rows()}>
          {(entry) => {
            const failing = () =>
              entry.level === 'fail' && entry.usage !== 'decorative';
            return (
              <tr
                data-pair-id={entry.id}
                data-level={entry.level}
                class={cn(failing() && 'bg-failure-bg')}
              >
                <td class="border-b border-edge-muted py-1.5 pl-2">
                  <PairSample
                    foreground={entry.foregroundColor}
                    background={entry.backgroundColor}
                  />
                </td>
                <th
                  scope="row"
                  class="border-b border-edge-muted px-3 py-1.5 text-left font-normal"
                >
                  <span class="block text-ink">{pairLabel(entry.id)}</span>
                  <span class="block text-xs text-ink-muted">
                    {usageLabel(entry.usage)}
                  </span>
                </th>
                <td class="border-b border-edge-muted px-2 py-1.5 font-mono text-xs tabular-nums text-ink">
                  {formatRatio(entry.result.ratio)}
                </td>
                <td class="border-b border-edge-muted px-2 py-1.5">
                  <LevelBadge level={entry.level} />
                </td>
                <td class="border-b border-edge-muted px-2 py-1.5 font-mono text-xs tabular-nums text-ink-muted">
                  {`Lc ${Math.round(entry.result.apcaLc)}`}
                </td>
                <td class="border-b border-edge-muted py-1.5 pr-2 text-right">
                  <Show
                    when={failing() && props.onFix}
                    fallback={
                      <CheckIcon
                        aria-hidden="true"
                        class={cn(
                          'ml-auto size-4',
                          entry.level === 'fail' ? 'invisible' : 'text-success'
                        )}
                      />
                    }
                  >
                    <Button
                      size="xs"
                      variant="secondary"
                      disabled={props.disabled}
                      aria-label={t('brandingStudio.fixPair', {
                        pair: pairLabel(entry.id),
                        mode: modeLabel(props.mode),
                      })}
                      onClick={() => props.onFix?.(entry.id)}
                    >
                      {t('brandingStudio.fix')}
                    </Button>
                  </Show>
                </td>
              </tr>
            );
          }}
        </For>
      </tbody>
    </table>
  );
}

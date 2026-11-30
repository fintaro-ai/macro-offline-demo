import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import SwapIcon from '@icon/system/regular/arrows-left-right.svg';
import EyedropperIcon from '@icon/system/regular/eyedropper.svg';
import { Button } from '@ui';
import { ResultAsync } from 'neverthrow';
import { createMemo, createSignal, For, Show } from 'solid-js';
import { checkContrast, fixContrast, formatRatio, toHex } from '../../engine';
import type { ColorHex, ContrastResult } from '../../engine/types';
import { ColorPopover } from './color-popover';
import { PairSample } from './contrast-table';

type EyeDropperConstructor = new () => {
  open(): Promise<{ sRGBHex: string }>;
};

function isEyeDropper(value: unknown): value is EyeDropperConstructor {
  return typeof value === 'function';
}

/** The browser's eyedropper (Chromium), when it has one. */
function eyeDropper(): EyeDropperConstructor | undefined {
  const candidate: unknown = Reflect.get(window, 'EyeDropper');
  return isEyeDropper(candidate) ? candidate : undefined;
}

const CHECKS: readonly {
  key: keyof Omit<ContrastResult, 'ratio' | 'apcaLc'>;
  label: () => string;
}[] = [
  { key: 'aaNormal', label: () => t('brandingStudio.checkAaNormal') },
  { key: 'aaLarge', label: () => t('brandingStudio.checkAaLarge') },
  { key: 'aaaNormal', label: () => t('brandingStudio.checkAaaNormal') },
  { key: 'aaaLarge', label: () => t('brandingStudio.checkAaaLarge') },
  { key: 'uiComponent', label: () => t('brandingStudio.checkUi') },
];

/** Any two colors: ratio, every WCAG level, APCA Lc, and a fix for the text color. */
export function PairChecker(props: {
  initialForeground: ColorHex;
  initialBackground: ColorHex;
  swatches: readonly ColorHex[];
}) {
  const [foreground, setForeground] = createSignal<ColorHex>(
    props.initialForeground
  );
  const [background, setBackground] = createSignal<ColorHex>(
    props.initialBackground
  );
  const result = createMemo(() => checkContrast(foreground(), background()));
  const dropper = eyeDropper();

  const pick = async (set: (value: ColorHex) => void) => {
    if (!dropper) return;
    const picked = await ResultAsync.fromPromise(
      new dropper().open(),
      () => undefined
    );
    if (picked.isErr()) return;
    const hex = toHex(picked.value.sRGBHex);
    if (hex) set(hex);
  };

  return (
    <div class="flex flex-col gap-4 rounded-xl border border-edge-muted bg-panel p-4">
      <div class="flex flex-wrap items-center gap-3">
        <div class="flex items-center gap-1">
          <span class="text-sm text-ink">{t('brandingStudio.foreground')}</span>
          <ColorPopover
            value={foreground()}
            label={t('brandingStudio.foreground')}
            showValue
            swatches={props.swatches}
            onChange={setForeground}
          />
          <Show when={dropper}>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t('brandingStudio.eyedropper', {
                target: t('brandingStudio.foreground'),
              })}
              tooltip={t('brandingStudio.eyedropper', {
                target: t('brandingStudio.foreground'),
              })}
              onClick={() =>
                fireAndForget(pick(setForeground), 'branding-eyedropper')
              }
            >
              <EyedropperIcon class="size-4" />
            </Button>
          </Show>
        </div>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={t('brandingStudio.swapColors')}
          tooltip={t('brandingStudio.swapColors')}
          onClick={() => {
            const previous = foreground();
            setForeground(background());
            setBackground(previous);
          }}
        >
          <SwapIcon class="size-4" />
        </Button>
        <div class="flex items-center gap-1">
          <span class="text-sm text-ink">{t('brandingStudio.background')}</span>
          <ColorPopover
            value={background()}
            label={t('brandingStudio.background')}
            showValue
            swatches={props.swatches}
            onChange={setBackground}
          />
          <Show when={dropper}>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t('brandingStudio.eyedropper', {
                target: t('brandingStudio.background'),
              })}
              tooltip={t('brandingStudio.eyedropper', {
                target: t('brandingStudio.background'),
              })}
              onClick={() =>
                fireAndForget(pick(setBackground), 'branding-eyedropper')
              }
            >
              <EyedropperIcon class="size-4" />
            </Button>
          </Show>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-4">
        <PairSample
          foreground={foreground()}
          background={background()}
          class="h-14 w-20 text-xl"
        />
        <div class="flex flex-col" aria-live="polite">
          <span
            class="font-mono text-2xl tabular-nums text-ink"
            data-pair-ratio
          >
            {formatRatio(result().ratio)}
          </span>
          <span class="font-mono text-xs text-ink-muted">
            {`APCA Lc ${Math.round(result().apcaLc)}`}
          </span>
        </div>
        <ul class="flex flex-wrap gap-1.5">
          <For each={CHECKS}>
            {(check) => (
              <li
                class={
                  result()[check.key]
                    ? 'rounded-full bg-success-bg px-2 py-0.5 text-xs text-success-ink'
                    : 'rounded-full bg-failure-bg px-2 py-0.5 text-xs text-failure-ink'
                }
              >
                {check.label()}
                {': '}
                {result()[check.key]
                  ? t('brandingStudio.passes')
                  : t('brandingStudio.fails')}
              </li>
            )}
          </For>
        </ul>
        <Button
          size="sm"
          variant="secondary"
          class="ml-auto"
          disabled={result().aaNormal}
          onClick={() =>
            setForeground(
              fixContrast(foreground(), background(), { ratio: 4.5 }).color
            )
          }
        >
          {t('brandingStudio.fixForeground')}
        </Button>
      </div>
    </div>
  );
}

import { t } from '@app/lib/i18n';
import { EntityIcon } from '@core/component/EntityIcon';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  CountBadge,
  Input,
  Surface,
  ToggleSwitch,
} from '@ui';
import { For, type JSX } from 'solid-js';
import { kitPreviewStyle } from '../../engine';
import type { ThemeMode } from '../../engine/types';
import { StudioPage } from '../components/studio-page';
import { useStudioUi } from '../context';
import { modeLabel } from '../labels';
import { sectionById } from '../section-list';

/** The menu's look without opening one: the same classes Dropdown.Content and its items use. */
function MenuFrame(props: { class?: string; children: JSX.Element }) {
  return (
    <Surface
      depth={2}
      hideBorder
      class={`menu-surface rounded-xl size-auto text-sm ${props.class ?? ''}`}
    >
      {props.children}
    </Surface>
  );
}

function MenuGroup(props: { children: JSX.Element }) {
  return <div class="flex flex-col p-1.5">{props.children}</div>;
}

function MenuItem(props: {
  class?: string;
  'data-highlighted'?: string;
  children: JSX.Element;
}) {
  return (
    <div
      data-highlighted={props['data-highlighted']}
      class={`group rounded-lg w-full flex items-center gap-1.5 p-1.5 px-2 text-left font-normal cursor-default outline-none data-highlighted:bg-ink/5 ${props.class ?? ''}`}
    >
      {props.children}
    </div>
  );
}

function Specimen(props: { title: string; children: JSX.Element }) {
  return (
    <section class="flex flex-col gap-2">
      <h3 class="text-xs font-medium uppercase tracking-wide text-ink-muted">
        {props.title}
      </h3>
      {props.children}
    </section>
  );
}

const CHART_VALUES = [38, 52, 46, 61, 74, 69] as const;

/** A small bar chart in the theme's accent, with a trend line. */
function SampleChart() {
  const width = 240;
  const height = 96;
  const bar = width / CHART_VALUES.length;
  const max = Math.max(...CHART_VALUES);
  const y = (value: number) => height - (value / max) * (height - 12);
  const line = CHART_VALUES.map(
    (value, index) => `${index * bar + bar / 2},${y(value) - 6}`
  ).join(' ');
  return (
    <figure class="flex flex-col gap-1">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        class="h-24 w-full"
        role="img"
        aria-label={t('brandingStudio.sampleChartTitle')}
      >
        <For each={CHART_VALUES}>
          {(value, index) => (
            <rect
              x={index() * bar + 6}
              y={y(value)}
              width={bar - 12}
              height={height - y(value)}
              rx="3"
              class="fill-accent"
              opacity={0.35 + (index() / CHART_VALUES.length) * 0.65}
            />
          )}
        </For>
        <polyline
          points={line}
          fill="none"
          class="stroke-ink"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      <figcaption class="text-xs text-ink-muted">
        {t('brandingStudio.sampleChartTitle')}
      </figcaption>
    </figure>
  );
}

/**
 * Tokens index.css derives once, at the root (`@theme`), from the theme
 * ramps. A scoped preview sets its own ramps, so it derives them again;
 * otherwise inputs, cards and panels would keep the page's colors.
 */
function scopedDerivedVars(mode: ThemeMode): Record<string, string> {
  return {
    '--color-panel': 'var(--theme-panel, var(--color-surface-1))',
    '--color-surface': 'var(--color-surface-1)',
    '--layer-surface': 'var(--color-surface-1)',
    '--color-list-control': 'var(--color-surface-2)',
    '--color-control': 'var(--color-list-control)',
    '--color-control-raised':
      'color-mix(in oklch, var(--color-surface-2) 95%, var(--color-content-0))',
    '--color-composer':
      mode === 'light' ? 'var(--color-surface-4)' : 'var(--color-surface-2)',
    '--color-composer-ink': 'var(--color-ink)',
    '--layer-inset': 'var(--color-surface-0)',
    '--color-inset': 'var(--layer-inset)',
    '--color-edge-frame':
      'color-mix(in oklch, var(--color-content-0) 8%, transparent)',
    '--color-edge-button':
      'color-mix(in oklch, var(--color-content-0) 5%, transparent)',
  };
}

const FILES = [
  { type: 'pdf', name: () => t('brandingStudio.filePdf') },
  { type: 'docx', name: () => t('brandingStudio.fileDocx') },
  { type: 'xlsx', name: () => t('brandingStudio.fileXlsx') },
  { type: 'pptx', name: () => t('brandingStudio.filePptx') },
  { type: 'png', name: () => t('brandingStudio.fileImage') },
  { type: 'mp4', name: () => t('brandingStudio.fileVideo') },
] as const;

/** Every specimen in one appearance of the applied kit. */
function Board(props: { mode: ThemeMode }) {
  const ui = useStudioUi();
  return (
    <div
      role="region"
      aria-label={modeLabel(props.mode)}
      data-theme-light={String(props.mode === 'light')}
      data-board-mode={props.mode}
      style={{
        ...kitPreviewStyle(ui.kit(), props.mode),
        ...scopedDerivedVars(props.mode),
      }}
      // A specimen, not a form: its controls show the look and do nothing.
      inert
      class="flex min-w-0 flex-col gap-6 rounded-xl border border-edge-muted bg-page p-5 text-ink"
    >
      <h2 class="text-sm font-medium">{modeLabel(props.mode)}</h2>

      <Specimen title={t('brandingStudio.boardButtons')}>
        <div class="flex flex-wrap items-center gap-2">
          <Button variant="primary">{t('brandingStudio.sampleSave')}</Button>
          <Button variant="accent">{t('brandingStudio.sampleSend')}</Button>
          <Button variant="secondary">
            {t('brandingStudio.sampleCancel')}
          </Button>
          <Button variant="ghost">{t('brandingStudio.sampleMore')}</Button>
          <Button variant="danger">{t('brandingStudio.sampleDelete')}</Button>
          <Button variant="link">{t('brandingStudio.sampleOpen')}</Button>
        </div>
      </Specimen>

      <Specimen title={t('brandingStudio.boardInputs')}>
        <div class="flex flex-col gap-2">
          <Input placeholder={t('brandingStudio.sampleEmail')} />
          <Input value="lena.hofer@alpenblick.example" />
          <div class="flex items-center gap-4 text-sm">
            <span class="flex items-center gap-2">
              <ToggleSwitch checked />
              {t('brandingStudio.sampleNotifications')}
            </span>
            <span class="flex items-center gap-2">
              <Checkbox checked>
                <Checkbox.Control />
              </Checkbox>
              {t('brandingStudio.sampleBadgeDone')}
            </span>
          </div>
        </div>
      </Specimen>

      <Specimen title={t('brandingStudio.boardCards')}>
        <Card variant="filled">
          <Card.Header>
            <Card.Title>{t('brandingStudio.sampleCardTitle')}</Card.Title>
            <Card.Description>
              {t('brandingStudio.sampleCardBody')}
            </Card.Description>
          </Card.Header>
          <Card.Footer>
            <Card.Metadata>Sophie Wagner</Card.Metadata>
            <Button size="sm" variant="secondary">
              {t('brandingStudio.sampleOpen')}
            </Button>
          </Card.Footer>
        </Card>
      </Specimen>

      <Specimen title={t('brandingStudio.boardToasts')}>
        <div class="flex items-start gap-3 rounded-xl border border-edge-muted bg-toast p-3 shadow-menu">
          <CheckCircleIcon class="mt-0.5 size-4 shrink-0 text-success" />
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <span class="text-sm font-medium">
              {t('brandingStudio.sampleToastTitle')}
            </span>
            <span class="text-sm text-ink-muted">
              {t('brandingStudio.sampleToastBody')}
            </span>
          </div>
          <Button size="sm" variant="secondary">
            {t('brandingStudio.sampleUndo')}
          </Button>
        </div>
      </Specimen>

      <Specimen title={t('brandingStudio.boardMenus')}>
        <MenuFrame class="w-56">
          <MenuGroup>
            <MenuItem>
              {t('brandingStudio.sampleMenuRename')}
            </MenuItem>
            <MenuItem data-highlighted="">
              {t('brandingStudio.sampleMenuDuplicate')}
            </MenuItem>
            <MenuItem>
              {t('brandingStudio.sampleMenuShare')}
            </MenuItem>
            <MenuItem class="text-failure">
              {t('brandingStudio.sampleMenuDelete')}
            </MenuItem>
          </MenuGroup>
        </MenuFrame>
      </Specimen>

      <Specimen title={t('brandingStudio.boardTables')}>
        <table class="w-full text-left text-sm">
          <thead class="text-xs text-ink-muted">
            <tr>
              <th class="border-b border-edge-muted py-1.5 font-medium">
                {t('brandingStudio.sampleTableCompany')}
              </th>
              <th class="border-b border-edge-muted py-1.5 font-medium">
                {t('brandingStudio.sampleTableStage')}
              </th>
              <th class="border-b border-edge-muted py-1.5 text-right font-medium">
                {t('brandingStudio.sampleTableValue')}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="border-b border-edge-muted py-1.5">
                Donautal Logistik AG
              </td>
              <td class="border-b border-edge-muted py-1.5">
                <Badge size="xs" variant="accent">
                  {t('brandingStudio.sampleStageOffer')}
                </Badge>
              </td>
              <td class="border-b border-edge-muted py-1.5 text-right tabular-nums">
                113.760 €
              </td>
            </tr>
            <tr>
              <td class="border-b border-edge-muted py-1.5">
                Brauerei Kaltenbach KG
              </td>
              <td class="border-b border-edge-muted py-1.5">
                <Badge size="xs" variant="success">
                  {t('brandingStudio.sampleStageWon')}
                </Badge>
              </td>
              <td class="border-b border-edge-muted py-1.5 text-right tabular-nums">
                42.660 €
              </td>
            </tr>
            <tr>
              <td class="py-1.5">Nordlicht Energie GmbH</td>
              <td class="py-1.5">
                <Badge size="xs" variant="outline">
                  {t('brandingStudio.sampleStageLead')}
                </Badge>
              </td>
              <td class="py-1.5 text-right tabular-nums">30.000 €</td>
            </tr>
          </tbody>
        </table>
      </Specimen>

      <Specimen title={t('brandingStudio.boardCharts')}>
        <SampleChart />
      </Specimen>

      <Specimen title={t('brandingStudio.boardBadges')}>
        <div class="flex flex-wrap items-center gap-2">
          <Badge variant="accent">{t('brandingStudio.sampleBadgeNew')}</Badge>
          <Badge variant="success">{t('brandingStudio.sampleBadgeDone')}</Badge>
          <Badge variant="violet">{t('brandingStudio.sampleBadgeAi')}</Badge>
          <Badge variant="outline">{t('brandingStudio.sampleStageLead')}</Badge>
          <CountBadge count={12} />
        </div>
      </Specimen>

      <Specimen title={t('brandingStudio.boardAvatars')}>
        <div class="flex items-center gap-2">
          <For each={['LH', 'MG', 'SW', 'JB']}>
            {(initials) => (
              <Avatar size="md">
                <Avatar.Fallback>{initials}</Avatar.Fallback>
              </Avatar>
            )}
          </For>
        </div>
      </Specimen>

      <Specimen title={t('brandingStudio.boardCode')}>
        <pre class="overflow-x-auto rounded-lg bg-inset p-3 font-mono text-xs leading-5">
          {`export function offerTotal(seats: number) {\n  return seats * 79 * 12; // € per year\n}`}
        </pre>
      </Specimen>

      <Specimen title={t('brandingStudio.boardMarkdown')}>
        <div class="flex flex-col gap-2 text-sm">
          <h4 class="text-base font-semibold">
            {t('brandingStudio.sampleMarkdownTitle')}
          </h4>
          <p>
            {t('brandingStudio.sampleMarkdownBody')}{' '}
            <span class="text-link underline">
              {t('brandingStudio.sampleMore')}
            </span>
          </p>
          <ul class="list-disc pl-5 text-ink-muted">
            <li>{t('brandingStudio.sampleMarkdownItem1')}</li>
            <li>{t('brandingStudio.sampleMarkdownItem2')}</li>
          </ul>
          <blockquote class="border-l-2 border-accent pl-3 text-ink-muted">
            {t('brandingStudio.sampleCardBody')}
          </blockquote>
        </div>
      </Specimen>

      <Specimen title={t('brandingStudio.boardMedia')}>
        <div class="grid grid-cols-2 gap-2">
          <figure class="flex flex-col gap-1">
            <div class="aspect-video rounded-lg bg-[linear-gradient(135deg,var(--color-accent),var(--color-surface-3))]" />
            <figcaption class="text-xs text-ink-muted">
              {t('brandingStudio.sampleImage')}
            </figcaption>
          </figure>
          <figure class="flex flex-col gap-1">
            <div
              class="flex aspect-video items-center justify-center rounded-lg"
              // A video frame is dark in either theme.
              style={{ background: 'rgb(0 0 0 / 0.72)', color: '#ffffff' }}
            >
              <PlayIcon class="size-6" />
            </div>
            <figcaption class="text-xs text-ink-muted">
              {t('brandingStudio.sampleVideo')}
            </figcaption>
          </figure>
        </div>
      </Specimen>

      <Specimen title={t('brandingStudio.boardFiles')}>
        <div class="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2">
          <For each={FILES}>
            {(file) => (
              <div class="flex items-center gap-2 rounded-lg border border-edge-muted bg-panel p-2">
                {/* The icon pads by a share of its parent's width: give it its own box. */}
                <span class="flex size-8 shrink-0">
                  <EntityIcon targetType={file.type} size="md" useBackground />
                </span>
                <span class="min-w-0 truncate text-xs">{file.name()}</span>
              </div>
            )}
          </For>
        </div>
      </Specimen>
    </div>
  );
}

/** The app's own components in the applied kit, light and dark side by side. */
export function ComponentsSection() {
  const section = sectionById('components');
  return (
    <StudioPage title={section.label} description={section.description}>
      <div class="grid gap-4 @[880px]/studio:grid-cols-2">
        <Board mode="light" />
        <Board mode="dark" />
      </div>
    </StudioPage>
  );
}

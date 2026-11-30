import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import { downloadFile } from '@filesystem/download';
import AlignBottomIcon from '@icon/system/regular/align-bottom-simple.svg';
import AlignCenterIcon from '@icon/system/regular/align-center-horizontal-simple.svg';
import AlignMiddleIcon from '@icon/system/regular/align-center-vertical-simple.svg';
import AlignLeftIcon from '@icon/system/regular/align-left-simple.svg';
import AlignRightIcon from '@icon/system/regular/align-right-simple.svg';
import AlignTopIcon from '@icon/system/regular/align-top-simple.svg';
import ArrowDownIcon from '@icon/system/regular/arrow-down.svg';
import ArrowUpIcon from '@icon/system/regular/arrow-up.svg';
import PathIcon from '@icon/system/regular/bezier-curve.svg';
import CircleIcon from '@icon/system/regular/circle.svg';
import CopyIcon from '@icon/system/regular/copy.svg';
import CursorIcon from '@icon/system/regular/cursor.svg';
import PrinterIcon from '@icon/system/regular/printer.svg';
import SquareIcon from '@icon/system/regular/square.svg';
import TextIcon from '@icon/system/regular/text-t.svg';
import TrashIcon from '@icon/system/regular/trash.svg';
import { Button, Tabs, TextField } from '@ui';
import { type Component, createSignal, For, Show } from 'solid-js';
import { createStore, produce } from 'solid-js/store';
import { Dynamic } from 'solid-js/web';
import {
  fontFamilyValue,
  markSvg,
  renderSvgToPng,
  sanitizeSvg,
  svgParts,
} from '../../../engine';
import type { ColorHex } from '../../../engine/types';
import { bytesBlob } from '../../actions';
import { ColorPopover } from '../../components/color-popover';
import { LabeledSlider } from '../../components/labeled-slider';
import { StudioSection } from '../../components/studio-page';
import { useStudioUi } from '../../context';
import { embeddedFontCss } from '../../core/font-embed';
import {
  type Align,
  ARTBOARD,
  alignLayer,
  croppedSvg,
  drawingSvg,
  type Layer,
  type LayerKind,
  layerBox,
  layerSvg,
  moveLayer,
  pathBox,
} from '../../core/vector';

type Tool = 'select' | LayerKind;

type Draft =
  | {
      kind: 'shape';
      tool: 'rect' | 'ellipse';
      x: number;
      y: number;
      x2: number;
      y2: number;
    }
  | { kind: 'move'; id: string; lastX: number; lastY: number }
  | { kind: 'path'; points: [number, number][] };

type EditorState = {
  layers: Layer[];
  selectedId?: string;
  tool: Tool;
  counters: Record<LayerKind, number>;
};

function layerName(layer: Layer): string {
  const names: Record<LayerKind, () => string> = {
    rect: () => t('brandingStudio.layerRect', { n: layer.n }),
    ellipse: () => t('brandingStudio.layerEllipse', { n: layer.n }),
    text: () => t('brandingStudio.layerText', { n: layer.n }),
    path: () => t('brandingStudio.layerPath', { n: layer.n }),
    svg: () => t('brandingStudio.layerSvg', { n: layer.n }),
  };
  return names[layer.kind]();
}

function fillOf(layer: Layer): ColorHex {
  return layer.fill === 'none' ? '#ffffff' : layer.fill;
}

function strokeOf(layer: Layer): ColorHex {
  return layer.stroke === 'none' ? '#000000' : layer.stroke;
}

/** Prints an SVG through a hidden frame: the browser's print dialog saves PDF. */
function printSvg(svg: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.position = 'fixed';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  frame.srcdoc = `<!doctype html><html><head><title>Logo</title><style>@page{margin:20mm}body{margin:0;display:flex;align-items:center;justify-content:center;height:100vh}svg{width:120mm;height:auto}</style></head><body>${svg}</body></html>`;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    frame.contentWindow?.addEventListener('afterprint', () => frame.remove());
  };
  document.body.append(frame);
}

/** A simple vector editor: shapes, text, paths and layers, exported as SVG, PNG or PDF. */
export function VectorEditor() {
  const ui = useStudioUi();
  const kit = () => ui.kit();
  const [state, setState] = createStore<EditorState>({
    layers: [],
    tool: 'select',
    counters: { rect: 0, ellipse: 0, text: 0, path: 0, svg: 0 },
  });
  const [draft, setDraft] = createSignal<Draft>();
  let canvas: SVGSVGElement | undefined;

  const selected = () =>
    state.layers.find((layer) => layer.id === state.selectedId);

  const point = (event: PointerEvent | MouseEvent): [number, number] => {
    const matrix = canvas?.getScreenCTM();
    if (!canvas || !matrix) return [0, 0];
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      matrix.inverse()
    );
    return [Math.round(at.x), Math.round(at.y)];
  };

  const add = (layer: Omit<Layer, 'id' | 'n'>) => {
    const n = state.counters[layer.kind] + 1;
    const id = crypto.randomUUID();
    setState(
      produce((editor) => {
        editor.counters[layer.kind] = n;
        editor.layers.push({ ...layer, id, n });
        editor.selectedId = id;
        editor.tool = 'select';
      })
    );
  };

  const update = (id: string, change: (layer: Layer) => Layer) =>
    setState(
      'layers',
      (layer) => layer.id === id,
      (layer) => change(layer)
    );

  const remove = (id: string | undefined) => {
    if (!id) return;
    setState(
      produce((editor) => {
        editor.layers = editor.layers.filter((layer) => layer.id !== id);
        editor.selectedId = undefined;
      })
    );
  };

  const reorder = (id: string, step: 1 | -1) =>
    setState(
      produce((editor) => {
        const index = editor.layers.findIndex((layer) => layer.id === id);
        const target = index + step;
        if (index < 0 || target < 0 || target >= editor.layers.length) return;
        const [layer] = editor.layers.splice(index, 1);
        if (layer) editor.layers.splice(target, 0, layer);
      })
    );

  const duplicate = (id: string) => {
    const layer = state.layers.find((candidate) => candidate.id === id);
    if (!layer) return;
    const { id: _id, n: _n, ...rest } = moveLayer(layer, 16, 16);
    add(rest);
  };

  const defaults = (): Pick<Layer, 'fill' | 'stroke' | 'strokeWidth'> => ({
    fill: kit().themes.light.primary,
    stroke: 'none',
    strokeWidth: 0,
  });

  const finishPath = () => {
    const current = draft();
    if (current?.kind !== 'path' || current.points.length < 2) {
      setDraft(undefined);
      return;
    }
    add({
      kind: 'path',
      ...pathBox(current.points),
      points: current.points,
      fill: 'none',
      stroke: kit().themes.light.primary,
      strokeWidth: 8,
    });
    setDraft(undefined);
  };

  const onPointerDown = (event: PointerEvent) => {
    const [x, y] = point(event);
    const tool = state.tool;
    if (tool === 'rect' || tool === 'ellipse') {
      setDraft({ kind: 'shape', tool, x, y, x2: x, y2: y });
      canvas?.setPointerCapture(event.pointerId);
      return;
    }
    if (tool === 'text') {
      add({
        kind: 'text',
        x,
        y,
        width: 240,
        height: 72,
        text: kit().appName,
        fontSize: 72,
        fontFamily: fontFamilyValue(kit().typography.heading),
        fontWeight: kit().typography.headingWeight ?? 700,
        ...defaults(),
      });
      return;
    }
    if (tool === 'path') {
      const current = draft();
      const points: [number, number][] =
        current?.kind === 'path' ? [...current.points, [x, y]] : [[x, y]];
      setDraft({ kind: 'path', points });
      return;
    }
    // Select: press a layer to select and drag it; the empty board clears.
    const target = event.target;
    const id =
      target instanceof Element
        ? target.closest('[data-layer-id]')?.getAttribute('data-layer-id')
        : undefined;
    setState('selectedId', id ?? undefined);
    if (id) {
      setDraft({ kind: 'move', id, lastX: x, lastY: y });
      canvas?.setPointerCapture(event.pointerId);
    }
  };

  const onPointerMove = (event: PointerEvent) => {
    const current = draft();
    if (!current || current.kind === 'path') return;
    const [x, y] = point(event);
    if (current.kind === 'shape') {
      setDraft({ ...current, x2: x, y2: y });
      return;
    }
    update(current.id, (layer) =>
      moveLayer(layer, x - current.lastX, y - current.lastY)
    );
    setDraft({ ...current, lastX: x, lastY: y });
  };

  const onPointerUp = () => {
    const current = draft();
    if (!current || current.kind === 'path') return;
    setDraft(undefined);
    if (current.kind !== 'shape') return;
    let width = Math.abs(current.x2 - current.x);
    let height = Math.abs(current.y2 - current.y);
    // A click without a drag draws a default-sized shape.
    if (width < 4 && height < 4) {
      width = 128;
      height = 128;
    }
    add({
      kind: current.tool,
      x: Math.min(current.x, current.x2),
      y: Math.min(current.y, current.y2),
      width,
      height,
      radius: current.tool === 'rect' ? 16 : undefined,
      ...defaults(),
    });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const layer = selected();
    if (event.key === 'Enter') {
      finishPath();
      return;
    }
    if (event.key === 'Escape') {
      setDraft(undefined);
      setState('selectedId', undefined);
      return;
    }
    if (!layer) return;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      remove(layer.id);
      return;
    }
    const step = event.shiftKey ? 10 : 1;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      update(layer.id, (current) => moveLayer(current, move[0], move[1]));
    }
  };

  const fontCss = async () => {
    const hasText = state.layers.some((layer) => layer.kind === 'text');
    return hasText ? await embeddedFontCss(kit().typography.heading) : '';
  };

  const startFromIcon = () => {
    const parts = svgParts(markSvg(kit()), 'editor-');
    if (!parts) return;
    add({
      kind: 'svg',
      x: 96,
      y: 96,
      width: 320,
      height: 320,
      markup: {
        viewBox: parts.viewBox,
        inner: parts.inner,
        attributes: parts.rootAttributes,
      },
      fill: kit().themes.light.primary,
      stroke: 'none',
      strokeWidth: 0,
    });
  };

  const useAs = async (slot: 'icon' | 'wordmark') => {
    const css = await fontCss();
    const svg = sanitizeSvg(
      slot === 'icon'
        ? drawingSvg(state.layers, css)
        : croppedSvg(state.layers, css)
    );
    if (!svg) return;
    ui.edit((current) => ({
      ...current,
      logos: { ...current.logos, [slot]: { svg } },
    }));
    toast.success(
      t('brandingStudio.uploadApplied', {
        slot:
          slot === 'icon'
            ? t('brandingStudio.logoSlotIcon')
            : t('brandingStudio.logoSlotWordmark'),
      })
    );
  };

  const download = async (format: 'svg' | 'png') => {
    const svg = drawingSvg(state.layers, await fontCss());
    if (format === 'svg') {
      await downloadFile(
        new Blob([svg], { type: 'image/svg+xml' }),
        'logo.svg'
      );
      return;
    }
    const png = await renderSvgToPng(svg, 1024);
    await downloadFile(bytesBlob(png, 'image/png'), 'logo.png');
  };

  const tools: readonly {
    id: Tool;
    label: () => string;
    icon: Component<{ class?: string }>;
  }[] = [
    {
      id: 'select',
      label: () => t('brandingStudio.toolSelect'),
      icon: CursorIcon,
    },
    { id: 'rect', label: () => t('brandingStudio.toolRect'), icon: SquareIcon },
    {
      id: 'ellipse',
      label: () => t('brandingStudio.toolEllipse'),
      icon: CircleIcon,
    },
    { id: 'text', label: () => t('brandingStudio.toolText'), icon: TextIcon },
    { id: 'path', label: () => t('brandingStudio.toolPath'), icon: PathIcon },
  ];
  const aligns: readonly {
    id: Align;
    label: () => string;
    icon: Component<{ class?: string }>;
  }[] = [
    {
      id: 'left',
      label: () => t('brandingStudio.alignLeft'),
      icon: AlignLeftIcon,
    },
    {
      id: 'center',
      label: () => t('brandingStudio.alignCenter'),
      icon: AlignCenterIcon,
    },
    {
      id: 'right',
      label: () => t('brandingStudio.alignRight'),
      icon: AlignRightIcon,
    },
    {
      id: 'top',
      label: () => t('brandingStudio.alignTop'),
      icon: AlignTopIcon,
    },
    {
      id: 'middle',
      label: () => t('brandingStudio.alignMiddle'),
      icon: AlignMiddleIcon,
    },
    {
      id: 'bottom',
      label: () => t('brandingStudio.alignBottom'),
      icon: AlignBottomIcon,
    },
  ];
  const swatches = (): ColorHex[] => [
    kit().themes.light.primary,
    kit().themes.light.accent,
    kit().themes.light.text,
    kit().themes.light.background,
    kit().themes.dark.primary,
    '#ffffff',
    '#000000',
  ];

  const draftShape = () => {
    const current = draft();
    if (current?.kind === 'shape') {
      const x = Math.min(current.x, current.x2);
      const y = Math.min(current.y, current.y2);
      const width = Math.abs(current.x2 - current.x);
      const height = Math.abs(current.y2 - current.y);
      return current.tool === 'rect'
        ? `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="16" fill="none" stroke="currentColor" stroke-dasharray="6 4"/>`
        : `<ellipse cx="${x + width / 2}" cy="${y + height / 2}" rx="${width / 2}" ry="${height / 2}" fill="none" stroke="currentColor" stroke-dasharray="6 4"/>`;
    }
    if (current?.kind === 'path') {
      const points = current.points.map(([x, y]) => `${x},${y}`).join(' ');
      return `<polyline points="${points}" fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="6 4"/>`;
    }
    return '';
  };

  return (
    <StudioSection
      title={t('brandingStudio.editorTitle')}
      actions={
        <Button size="sm" variant="secondary" onClick={startFromIcon}>
          {t('brandingStudio.editorStartFromLogo')}
        </Button>
      }
    >
      <div class="grid gap-4 @[880px]/studio:grid-cols-[auto_minmax(0,1fr)_16rem]">
        <Tabs
          aria-label={t('brandingStudio.editorTools')}
          iconOnly
          size="md"
          options={tools.map((tool) => ({
            value: tool.id,
            label: tool.label(),
            icon: tool.icon,
          }))}
          value={state.tool}
          onChange={(tool) => {
            finishPath();
            setState('tool', tool);
          }}
          class="self-start"
        />

        <div class="flex min-w-0 flex-col gap-2">
          <svg
            ref={canvas}
            viewBox={`0 0 ${ARTBOARD} ${ARTBOARD}`}
            role="group"
            aria-label={t('brandingStudio.editorCanvas')}
            tabIndex={0}
            class="aspect-square w-full max-w-[32rem] touch-none select-none rounded-xl border border-edge-muted bg-[length:32px_32px] text-accent outline-none focus-visible:ring-2 focus-visible:ring-accent"
            style={{
              'background-color': '#ffffff',
              'background-image':
                'linear-gradient(to right, rgb(0 0 0 / 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgb(0 0 0 / 0.05) 1px, transparent 1px)',
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onDblClick={finishPath}
            onKeyDown={onKeyDown}
          >
            <For each={state.layers}>
              {(layer) => (
                <g data-layer-id={layer.id} innerHTML={layerSvg(layer)} />
              )}
            </For>
            <Show when={selected()}>
              {(layer) => {
                const box = () => layerBox(layer());
                return (
                  <rect
                    x={box().x - 4}
                    y={box().y - 4}
                    width={box().width + 8}
                    height={box().height + 8}
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-dasharray="6 4"
                    pointer-events="none"
                  />
                );
              }}
            </Show>
            <g innerHTML={draftShape()} />
          </svg>
          <Show when={state.tool === 'path'}>
            <p class="text-xs text-ink-muted">
              {t('brandingStudio.editorPathHint')}
            </p>
          </Show>
          <div class="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              disabled={!ui.editable() || state.layers.length === 0}
              onClick={() =>
                fireAndForget(useAs('icon'), 'branding-editor-use')
              }
            >
              {t('brandingStudio.editorUseIcon')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!ui.editable() || state.layers.length === 0}
              onClick={() =>
                fireAndForget(useAs('wordmark'), 'branding-editor-use')
              }
            >
              {t('brandingStudio.editorUseWordmark')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={state.layers.length === 0}
              onClick={() =>
                fireAndForget(download('svg'), 'branding-editor-svg')
              }
            >
              {t('brandingStudio.downloadSvg')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={state.layers.length === 0}
              onClick={() =>
                fireAndForget(download('png'), 'branding-editor-png')
              }
            >
              {t('brandingStudio.downloadPng')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={state.layers.length === 0}
              onClick={() =>
                fireAndForget(
                  (async () =>
                    printSvg(drawingSvg(state.layers, await fontCss())))(),
                  'branding-editor-print'
                )
              }
            >
              <PrinterIcon class="size-4" />
              {t('brandingStudio.editorPrint')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={state.layers.length === 0}
              onClick={() => setState({ layers: [], selectedId: undefined })}
            >
              {t('brandingStudio.editorClear')}
            </Button>
          </div>
        </div>

        <div class="flex min-w-0 flex-col gap-4">
          <section
            aria-label={t('brandingStudio.editorLayers')}
            class="flex flex-col gap-1.5"
          >
            <h3 class="text-sm font-medium text-ink">
              {t('brandingStudio.editorLayers')}
            </h3>
            <Show
              when={state.layers.length > 0}
              fallback={
                <p class="text-xs text-ink-muted">
                  {t('brandingStudio.editorNoLayers')}
                </p>
              }
            >
              <ul class="flex flex-col-reverse gap-0.5">
                <For each={state.layers}>
                  {(layer) => (
                    <li>
                      <Button
                        size="sm"
                        variant="ghost"
                        fullWidth
                        aria-pressed={layer.id === state.selectedId}
                        aria-label={t('brandingStudio.selectLayer', {
                          name: layerName(layer),
                        })}
                        onClick={() => setState('selectedId', layer.id)}
                        class="justify-start"
                      >
                        {layerName(layer)}
                      </Button>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </section>

          <Show when={selected()}>
            {(layer) => (
              <section
                aria-label={layerName(layer())}
                class="flex flex-col gap-3 rounded-xl border border-edge-muted bg-panel p-3"
              >
                <div class="flex flex-wrap gap-0.5">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t('brandingStudio.bringForward')}
                    tooltip={t('brandingStudio.bringForward')}
                    onClick={() => reorder(layer().id, 1)}
                  >
                    <ArrowUpIcon class="size-4" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t('brandingStudio.sendBackward')}
                    tooltip={t('brandingStudio.sendBackward')}
                    onClick={() => reorder(layer().id, -1)}
                  >
                    <ArrowDownIcon class="size-4" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t('brandingStudio.duplicateLayer')}
                    tooltip={t('brandingStudio.duplicateLayer')}
                    onClick={() => duplicate(layer().id)}
                  >
                    <CopyIcon class="size-4" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="danger-ghost"
                    aria-label={t('brandingStudio.deleteLayer')}
                    tooltip={t('brandingStudio.deleteLayer')}
                    onClick={() => remove(layer().id)}
                  >
                    <TrashIcon class="size-4" />
                  </Button>
                </div>
                <div class="flex flex-wrap gap-0.5">
                  <For each={aligns}>
                    {(align) => (
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={align.label()}
                        tooltip={align.label()}
                        onClick={() =>
                          update(layer().id, (current) =>
                            alignLayer(current, align.id)
                          )
                        }
                      >
                        <Dynamic component={align.icon} class="size-4" />
                      </Button>
                    )}
                  </For>
                </div>
                <div class="flex items-center justify-between gap-2 text-sm text-ink">
                  {t('brandingStudio.editorFill')}
                  <ColorPopover
                    value={fillOf(layer())}
                    label={t('brandingStudio.editorFill')}
                    swatches={swatches()}
                    onChange={(fill) =>
                      update(layer().id, (current) => ({ ...current, fill }))
                    }
                  />
                </div>
                <div class="flex items-center justify-between gap-2 text-sm text-ink">
                  {t('brandingStudio.editorStroke')}
                  <ColorPopover
                    value={strokeOf(layer())}
                    label={t('brandingStudio.editorStroke')}
                    swatches={swatches()}
                    onChange={(stroke) =>
                      update(layer().id, (current) => ({
                        ...current,
                        stroke,
                        strokeWidth: current.strokeWidth || 4,
                      }))
                    }
                  />
                </div>
                <LabeledSlider
                  label={t('brandingStudio.editorStrokeWidth')}
                  value={layer().strokeWidth}
                  min={0}
                  max={32}
                  step={1}
                  valueText={t('brandingStudio.pixels', {
                    value: layer().strokeWidth,
                  })}
                  onChange={(strokeWidth) =>
                    update(layer().id, (current) => ({
                      ...current,
                      strokeWidth,
                    }))
                  }
                />
                <Show when={layer().kind === 'text'}>
                  <TextField
                    value={layer().text ?? ''}
                    onChange={(text) =>
                      update(layer().id, (current) => ({ ...current, text }))
                    }
                    class="flex flex-col gap-1.5"
                  >
                    <TextField.Label class="text-sm text-ink">
                      {t('brandingStudio.editorTextContent')}
                    </TextField.Label>
                    <TextField.Input />
                  </TextField>
                  <LabeledSlider
                    label={t('brandingStudio.editorFontSize')}
                    value={layer().fontSize ?? 72}
                    min={12}
                    max={240}
                    step={2}
                    valueText={t('brandingStudio.pixels', {
                      value: layer().fontSize ?? 72,
                    })}
                    onChange={(fontSize) =>
                      update(layer().id, (current) => ({
                        ...current,
                        fontSize,
                      }))
                    }
                  />
                </Show>
              </section>
            )}
          </Show>
        </div>
      </div>
    </StudioSection>
  );
}

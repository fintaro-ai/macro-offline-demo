/**
 * The desk toolbar along the foot of the desk: the activity switch on the
 * left, the dock in the middle (one button per open window, a rule, then the
 * window tools), the command field on the right. The dock is one ARIA
 * toolbar with a single Tab stop and arrow-key movement; a tool that cannot
 * run stays focusable (`aria-disabled`) and says why in its name. On a phone
 * there are no windows, so only the command field remains. Draws what the
 * shell hands it; the model (`toolbar-model.ts`) decides, the shell sends the
 * window ops.
 */
import { t } from '@app/lib/i18n';
import { createSignal, For, type JSX, Show } from 'solid-js';
import { MacroIcon } from '../kit/macro-icon';
import { Glyph, type GlyphName } from './icons';
import {
  type DockItem,
  roveStop,
  roveTarget,
  TOOL_IDS,
  type ToolBlock,
  type ToolId,
  type ToolState,
} from './toolbar-model';

export type ToolbarProps = {
  phone: boolean;
  items: readonly DockItem[];
  /** The name of a window's module; frame windows report no title. */
  labelOf: (id: string) => string;
  tools: Record<ToolId, ToolState>;
  /** The two tools that switch a mode on and off. */
  pressed: Record<'overview' | 'desktop', boolean>;
  activityOpen: boolean;
  /** The element the activity switch opens and closes. */
  activityId: string;
  /** A short line saying what the last command did; none when empty. */
  status: string | undefined;
  inputRef: (input: HTMLInputElement) => void;
  onActivity: () => void;
  onWindow: (item: DockItem, button: HTMLElement) => void;
  onTool: (tool: ToolId) => void;
  /** The command field was sent; blank text is the search. */
  onCommand: (text: string) => void;
};

const TOOL_GLYPH: Record<ToolId, GlyphName> = {
  overview: 'overview',
  desktop: 'desktop',
  left: 'snapLeft',
  right: 'snapRight',
  tidy: 'tidy',
};

function toolName(tool: ToolId): string {
  if (tool === 'overview') return t('demoVariants.lotseToolOverview');
  if (tool === 'desktop') return t('demoVariants.lotseToolDesktop');
  if (tool === 'left') return t('demoVariants.lotseToolLeft');
  if (tool === 'right') return t('demoVariants.lotseToolRight');
  return t('demoVariants.lotseToolTidy');
}

function reason(why: ToolBlock): string {
  if (why === 'window') return t('demoVariants.lotseToolNeedsWindow');
  if (why === 'wide') return t('demoVariants.lotseToolNeedsWide');
  return t('demoVariants.lotseToolNeedsDesk');
}

/** A tool's name, with the reason added while it cannot run. */
export function toolLabel(tool: ToolId, state: ToolState): string {
  const name = toolName(tool);
  return state.enabled
    ? name
    : t('demoVariants.lotseToolBlocked', { name, why: reason(state.why) });
}

type Tip = { text: string; left: number; top: number };

export function Toolbar(props: ToolbarProps) {
  const [rover, setRover] = createSignal<string>();
  const [tip, setTip] = createSignal<Tip>();
  let dock: HTMLDivElement | undefined;
  let input: HTMLInputElement | undefined;

  const ids = () => [
    ...props.items.map((item) => `w:${item.pane}`),
    ...TOOL_IDS.map((tool) => `t:${tool}`),
  ];
  const stop = () => roveStop(ids(), rover());

  const showTip = (button: HTMLElement, text: string) => {
    const box = button.getBoundingClientRect();
    setTip({ text, left: box.left + box.width / 2, top: box.top });
  };
  const tipFor = (text: () => string) => ({
    onPointerEnter: (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      showTip(event.currentTarget as HTMLElement, text());
    },
    onPointerLeave: () => setTip(undefined),
    onFocus: (event: FocusEvent) => {
      const button = event.currentTarget as HTMLElement;
      if (button.matches(':focus-visible')) showTip(button, text());
    },
    onBlur: () => setTip(undefined),
  });

  const onKeyDown = (event: KeyboardEvent) => {
    const from = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-rove]'
    );
    if (!from || !dock) return;
    const next = roveTarget(ids(), from.dataset.rove, event.key);
    if (next === undefined) return;
    event.preventDefault();
    setRover(next);
    dock.querySelector<HTMLElement>(`[data-rove="${next}"]`)?.focus();
  };

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!input) return;
    const text = input.value;
    input.value = '';
    props.onCommand(text);
  };

  const form = (): JSX.Element => (
    <form class="lo-command-form" onSubmit={submit}>
      <Glyph name="search" />
      <input
        ref={(element) => {
          input = element;
          props.inputRef(element);
        }}
        class="lo-command-input"
        type="text"
        autocomplete="off"
        spellcheck={false}
        enterkeyhint="go"
        aria-keyshortcuts="Alt+K"
        aria-label={t('demoVariants.lotseCommandLabel')}
        placeholder={t('demoVariants.lotseCommandPlaceholder')}
        onKeyDown={(event) => {
          if (event.key === 'Escape') event.currentTarget.blur();
        }}
      />
      <kbd class="lo-kbd" aria-hidden="true">
        {t('demoVariants.lotseCommandKey')}
      </kbd>
      <button
        type="submit"
        class="lo-command-go"
        aria-label={t('demoVariants.lotseCommandRun')}
      >
        <Glyph name="send" />
      </button>
    </form>
  );

  return (
    <div
      class="lo-toolbar"
      data-phone={props.phone ? '' : undefined}
      role="group"
      aria-label={t('demoVariants.lotseToolbar')}
    >
      <Show when={props.status}>
        {(text) => (
          <p class="lo-toolbar-status" role="status">
            {text()}
          </p>
        )}
      </Show>
      <Show when={!props.phone} fallback={form()}>
        <button
          type="button"
          class="lo-bar-button lo-activity"
          aria-expanded={props.activityOpen}
          aria-controls={props.activityOpen ? props.activityId : undefined}
          onClick={() => props.onActivity()}
        >
          <Glyph name="activity" />
          <span class="lo-activity-label">
            {t('demoVariants.lotseActivity')}
          </span>
        </button>
        <div
          ref={dock}
          class="lo-dock"
          role="toolbar"
          aria-orientation="horizontal"
          aria-label={t('demoVariants.lotseDock')}
          onKeyDown={onKeyDown}
        >
          <For each={props.items}>
            {(item) => {
              const label = () =>
                (item.id ? props.labelOf(item.id) : '') ||
                item.title ||
                t('demoVariants.lotseWindow');
              const name = () =>
                item.state === 'min'
                  ? t('demoVariants.lotseWindowMinimized', { name: label() })
                  : label();
              return (
                <button
                  type="button"
                  class="lo-dock-item"
                  data-kit-dock={item.pane}
                  data-state={item.state}
                  data-rove={`w:${item.pane}`}
                  tabindex={stop() === `w:${item.pane}` ? 0 : -1}
                  aria-label={name()}
                  aria-current={item.state === 'front' ? 'true' : undefined}
                  onFocusIn={() => setRover(`w:${item.pane}`)}
                  onClick={(event) => {
                    setTip(undefined);
                    props.onWindow(item, event.currentTarget);
                  }}
                  {...tipFor(name)}
                >
                  <Show when={item.id} fallback={<Glyph name="maximize" />}>
                    {(id) => <MacroIcon id={id()} class="lo-glyph" />}
                  </Show>
                </button>
              );
            }}
          </For>
          <Show when={props.items.length === 0}>
            <span class="lo-muted lo-dock-empty">
              {t('demoVariants.lotseDockEmpty')}
            </span>
          </Show>
          <span class="lo-dock-rule" aria-hidden="true" />
          <For each={TOOL_IDS}>
            {(tool) => {
              const state = () => props.tools[tool];
              const label = () => toolLabel(tool, state());
              const pressed = () =>
                tool === 'overview' || tool === 'desktop'
                  ? props.pressed[tool]
                  : undefined;
              return (
                <button
                  type="button"
                  class="lo-dock-item lo-dock-tool"
                  data-kit-tool={tool}
                  data-rove={`t:${tool}`}
                  tabindex={stop() === `t:${tool}` ? 0 : -1}
                  aria-label={label()}
                  aria-disabled={state().enabled ? undefined : 'true'}
                  aria-pressed={pressed()}
                  onFocusIn={() => setRover(`t:${tool}`)}
                  onClick={() => {
                    if (state().enabled) props.onTool(tool);
                  }}
                  {...tipFor(label)}
                >
                  <Glyph name={TOOL_GLYPH[tool]} />
                </button>
              );
            }}
          </For>
        </div>
        {form()}
        <Show when={tip()}>
          {(place) => (
            <div
              class="lo-tip"
              aria-hidden="true"
              style={{ left: `${place().left}px`, top: `${place().top}px` }}
            >
              {place().text}
            </div>
          )}
        </Show>
      </Show>
    </div>
  );
}

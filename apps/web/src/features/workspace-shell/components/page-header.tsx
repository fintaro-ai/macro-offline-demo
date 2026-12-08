import { t } from '@app/lib/i18n';
import { createSignal, type JSX, onCleanup, onMount, Show } from 'solid-js';

/** An intro text: two lines with "more" on phones, complete from tablets on. */
export function Kurztext(props: { children: JSX.Element }) {
  let paragraph: HTMLParagraphElement | undefined;
  const [open, setOpen] = createSignal(false);
  const [long, setLong] = createSignal(false);
  onMount(() => {
    const el = paragraph;
    if (!el) return;
    const measure = () => setLong(el.scrollHeight > el.clientHeight + 2);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    onCleanup(() => observer.disconnect());
  });
  return (
    <div class="mt-1.5 max-w-2xl md:mt-2">
      <p
        ref={paragraph}
        class="text-[14px] text-ws-muted md:text-[15px]"
        classList={{ 'line-clamp-2 md:line-clamp-none': !open() }}
      >
        {props.children}
      </p>
      {/* Always there on phones, only invisible while the text is not cut, so the layout does not jump after measuring. */}
      <button
        type="button"
        onClick={() => setOpen(!open())}
        class="mt-0.5 min-h-8 text-[13px] font-medium text-ws-accent-readable md:hidden"
        classList={{ invisible: !long() && !open() }}
        aria-expanded={open()}
      >
        {open() ? t('workspaceShell.less') : t('workspaceShell.more')}
      </button>
    </div>
  );
}

/** A page's title block: eyebrow, title, intro text and actions on the right. */
export function PageHeader(props: {
  eyebrow?: string;
  titel: string;
  text?: JSX.Element;
  children?: JSX.Element;
}) {
  return (
    <header class="flex flex-col gap-3 px-4 pt-4 pb-3 sm:flex-row sm:items-end sm:justify-between md:px-8 md:pt-8 md:pb-4">
      <div>
        <Show when={props.eyebrow}>
          <div class="ws-eyebrow mb-1">{props.eyebrow}</div>
        </Show>
        <h1 class="text-[1.7rem] font-semibold leading-tight tracking-[-0.045em] md:text-[2.6rem]">
          {props.titel}
        </h1>
        <Show when={props.text}>
          <Kurztext>{props.text}</Kurztext>
        </Show>
      </div>
      <Show when={props.children}>
        <div class="flex flex-wrap gap-2">{props.children}</div>
      </Show>
    </header>
  );
}

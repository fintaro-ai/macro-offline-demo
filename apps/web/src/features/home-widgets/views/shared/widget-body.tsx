/**
 * What a widget shows under its header, chosen by its item: a database's
 * table, a note or canvas in its editor, an HTML page in its sandboxed
 * frame, or any other document as its preview card. On touch a widget takes no input
 * (`interactive` is false), so the list scrolls over it; its host opens the
 * item on a tap.
 */

import { EmbeddedBlock } from '@components/app/embedded-block';
import { DocumentPreviewContent } from '@core/component/DocumentPreview';
import { fileTypeToBlockName } from '@core/constant/allBlocks';
import { lazyNamed } from '@core/util/lazyNamed';
import type { HomeWidget } from '@service-storage/home-widgets';
import { cn } from '@ui';
import { createSignal, Match, onMount, Suspense, Switch } from 'solid-js';
import { type WidgetLoadState, widgetView } from '../../core/home-widgets';
import { HtmlWidgetFrame } from './html-widget-frame';

// The database table loads its own code only when a database widget shows.
const DocumentDatabase = lazyNamed(
  () => import('@app/features/block-database/document-database'),
  'DocumentDatabase'
);

export type WidgetBodyProps = {
  widget: HomeWidget;
  /** The tallest it shows; taller content scrolls inside it. */
  maxHeight: number;
  /** `false` on touch: it shows live but takes no input. */
  interactive: boolean;
  onLoadState: (state: WidgetLoadState) => void;
};

/** Reports ready once mounted: the body shows its own loading and errors. */
function ReadyOnMount(props: {
  onLoadState: (state: WidgetLoadState) => void;
}) {
  onMount(() => props.onLoadState('ready'));
  return null;
}

/** A note or canvas in its editor, which takes the keyboard while focused. */
function EditorWidget(props: WidgetBodyProps) {
  const [active, setActive] = createSignal(false);
  return (
    <div
      class={cn('relative w-full', !props.interactive && 'pointer-events-none')}
      style={{ height: `${props.maxHeight}px` }}
      inert={!props.interactive}
      onFocusIn={() => setActive(true)}
      onFocusOut={(event) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node && event.currentTarget.contains(next)))
          setActive(false);
      }}
    >
      <EmbeddedBlock
        kind={props.widget.fileType === 'canvas' ? 'canvas' : 'md'}
        documentId={props.widget.itemId}
        name={props.widget.name}
        active={active()}
        onExit={() => setActive(false)}
        scopeName="home-widget"
      />
    </div>
  );
}

export function WidgetBody(props: WidgetBodyProps) {
  const [collapsed, setCollapsed] = createSignal(false);
  const reserved = () => ({ height: `${props.maxHeight}px` });

  return (
    <Suspense fallback={<div class="w-full" style={reserved()} />}>
      <Switch>
        <Match when={widgetView(props.widget) === 'database'}>
          <ReadyOnMount onLoadState={props.onLoadState} />
          <div
            class={cn(
              'w-full overflow-y-auto',
              !props.interactive && 'pointer-events-none'
            )}
            style={{ 'max-height': `${props.maxHeight}px` }}
            inert={!props.interactive}
          >
            <DocumentDatabase
              databaseId={props.widget.itemId}
              name={props.widget.name}
              collapsed={collapsed()}
              onToggle={() => setCollapsed((value) => !value)}
            />
          </div>
        </Match>
        <Match when={widgetView(props.widget) === 'editor'}>
          <ReadyOnMount onLoadState={props.onLoadState} />
          <EditorWidget {...props} />
        </Match>
        <Match when={widgetView(props.widget) === 'html'}>
          <HtmlWidgetFrame
            documentId={props.widget.itemId}
            name={props.widget.name}
            height={props.maxHeight}
            interactive={props.interactive}
            onLoadState={props.onLoadState}
          />
        </Match>
        <Match when={widgetView(props.widget) === 'card'}>
          <ReadyOnMount onLoadState={props.onLoadState} />
          <div
            class={cn('w-full', !props.interactive && 'pointer-events-none')}
            inert={!props.interactive}
          >
            <DocumentPreviewContent
              documentInfo={{
                id: props.widget.itemId,
                name: props.widget.name,
                type: fileTypeToBlockName(props.widget.fileType),
                params: {},
                isOpenable: true,
              }}
            />
          </div>
        </Match>
      </Switch>
    </Suspense>
  );
}

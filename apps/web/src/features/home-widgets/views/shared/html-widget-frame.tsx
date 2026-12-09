/**
 * A dashboard tile: an HTML page in a sandboxed frame. The frame runs the
 * page's own script and style and nothing else: no same-origin access, no
 * network, no navigation (the policy is in `htmlWidgetDocument`). It follows
 * the app's light or dark scheme through the frame's `color-scheme`. On touch
 * the tile takes no input, so the list scrolls over it.
 */

import { createThemeType } from '@app/components/diff-view/pierre/theme';
import { t } from '@app/lib/i18n';
import { useQuery } from '@tanstack/solid-query';
import { cn } from '@ui';
import { createEffect, Match, Switch } from 'solid-js';
import type { WidgetLoadState } from '../../core/home-widgets';
import { htmlWidgetDocument } from '../../core/html-widget';
import { htmlWidgetSourceQueryOptions } from '../../queries/html-widget-source';

export function HtmlWidgetFrame(props: {
  documentId: string;
  name: string;
  height: number;
  interactive: boolean;
  onLoadState: (state: WidgetLoadState) => void;
}) {
  const source = useQuery(() => htmlWidgetSourceQueryOptions(props.documentId));
  const scheme = createThemeType();

  createEffect(() => {
    if (source.isError && !source.data) props.onLoadState('failed');
    else if (source.isSuccess) props.onLoadState('ready');
  });

  return (
    <div
      class="relative w-full bg-surface"
      style={{ height: `${props.height}px` }}
      data-html-widget={props.documentId}
    >
      <Switch>
        <Match when={source.isSuccess}>
          <iframe
            title={t('homeWidgets.dashboardFrameTitle', {
              name: props.name,
            })}
            class={cn(
              'size-full border-0',
              !props.interactive && 'pointer-events-none'
            )}
            style={{ 'color-scheme': scheme() }}
            inert={!props.interactive}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            loading="lazy"
            srcdoc={htmlWidgetDocument(source.data ?? '')}
          />
        </Match>
      </Switch>
    </div>
  );
}

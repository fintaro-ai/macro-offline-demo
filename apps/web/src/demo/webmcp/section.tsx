// The demo controls' WebMCP section: whether this browser has the API,
// how many tools it took, and the way into the tool inspector.
import { t } from '@app/lib/i18n';
import PlugsIcon from '@icon/system/regular/plugs-connected.svg';
import { NavRow, openDialog } from '@ui';
import { cn } from '@ui/utils/classname';
import { Show } from 'solid-js';
import { demoShows } from '../settings/access';
import { useDemoShell } from '../ui/context';
import { registerDemoPanelSection } from '../ui/extensions';
import { WebMcpInspector } from './inspector';
import { webMcp } from './instance';

const INSPECTOR_KEY = 'demo-webmcp-inspector';

export function openWebMcpInspector(): void {
  openDialog(WebMcpInspector, {}, { key: INSPECTOR_KEY });
}

function WebMcpSection() {
  const shell = useDemoShell();
  const state = () => webMcp()?.state;
  const toolCount = () => {
    const runtime = webMcp();
    // Reading the revision makes the count follow a rebuilt catalogue.
    return runtime && runtime.state.revision >= 0 ? runtime.tools().length : 0;
  };
  const statusText = () => {
    const current = state();
    if (!current?.apiAvailable) {
      return t('demo.webmcpUnavailable', { count: toolCount() });
    }
    return t('demo.webmcpAvailable', { count: current.registered.length });
  };

  return (
    <section
      data-demo-webmcp-section
      data-api={String(state()?.apiAvailable ?? false)}
      data-registered={state()?.registered.length ?? 0}
      aria-labelledby="demo-webmcp-title"
      class="flex flex-col gap-1"
    >
      <div class="flex flex-col gap-1 px-2 py-1.5">
        <h3 id="demo-webmcp-title" class="text-sm font-medium text-ink">
          {t('demo.webmcpTitle')}
        </h3>
        <div
          data-demo-webmcp-status
          class="flex items-start gap-2 text-xs leading-5 text-ink-muted"
        >
          <span
            class={cn(
              'mt-1.5 size-2 shrink-0 rounded-full',
              state()?.apiAvailable ? 'bg-success' : 'bg-ink/30'
            )}
          />
          <span>{statusText()}</span>
        </div>
        <Show when={(state()?.failed.length ?? 0) > 0}>
          <p class="text-xs leading-5 text-failure-ink">
            {t('demo.webmcpSomeRefused', {
              count: state()?.failed.length ?? 0,
            })}
          </p>
        </Show>
      </div>
      <NavRow
        class="min-h-8 items-start py-1.5 text-ink touch:min-h-11"
        onClick={() => {
          shell.closePanel();
          openWebMcpInspector();
        }}
      >
        <PlugsIcon class="mt-0.5 size-4 shrink-0" />
        <span class="flex min-w-0 flex-1 flex-col items-start text-left">
          <span class="whitespace-normal">{t('demo.webmcpOpenInspector')}</span>
          <span class="whitespace-normal text-xs font-normal text-ink-muted">
            {t('demo.webmcpOpenInspectorDescription')}
          </span>
        </span>
      </NavRow>
    </section>
  );
}

/** Puts the section into the demo controls; returns the function that removes it. */
export function registerWebMcpPanelSection(): () => void {
  return registerDemoPanelSection({
    id: 'webmcp',
    order: 650,
    shown: () => demoShows('demo-webmcp'),
    render: () => <WebMcpSection />,
  });
}

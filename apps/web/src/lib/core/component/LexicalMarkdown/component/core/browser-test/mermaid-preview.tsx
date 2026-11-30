import '@app/index.css';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { installImageCsp } from '@core/security/image-csp';
import { For } from 'solid-js';
import { render } from 'solid-js/web';
import { initializeLexical } from '../../../init';
import { MERMAID_CONFIG } from '../../accessory/mermaid';
import { StaticMarkdown, StaticMarkdownContext } from '../StaticMarkdown';
import {
  EXTERNAL_DIAGRAMS,
  HOSTILE_DIAGRAMS,
  SEQUENCE_DIAGRAMS,
  UNSUPPORTED_TYPE_DIAGRAMS,
} from './mermaid-hostile';

declare global {
  interface Window {
    mermaidHandlers: string[];
    cspViolations: string[];
    renderUnguarded: (source: string) => Promise<string>;
  }
}

// The app's image policy, installed the way `index.tsx` does, before anything
// renders. `?nocsp` leaves it out, so a test can show that a probe it relies on
// does reach the network without the policy.
if (!new URLSearchParams(location.search).has('nocsp')) installImageCsp();

initializeLexical();

// What the policy blocked, by URL.
window.cspViolations = [];
document.addEventListener('securitypolicyviolation', (event) => {
  window.cspViolations.push(event.blockedURI);
});

// Draws a source with the renderer directly, past every check of
// `renderMermaid`, into the scratch SVG the renderer puts under `document.body`.
// It shows what the page's own policy does when the other layers are gone.
window.renderUnguarded = async (source) => {
  const { default: mermaid } = await import('mermaid');
  mermaid.initialize(MERMAID_CONFIG);
  try {
    await mermaid.render('macro-mermaid-unguarded', source);
    return 'drawn';
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  } finally {
    document.getElementById('macro-mermaid-unguarded')?.remove();
    document.getElementById('dmacro-mermaid-unguarded')?.remove();
  }
};

// Each hostile diagram records into this list if anything in it runs.
window.mermaidHandlers = [];

const FLOWCHART = [
  'flowchart TD',
  '  A[Start] --> B{Choice}',
  '  B --> C[End]',
];
const BROKEN = ['flowchart TD', '  A[Start] -->', '  B ??? C'];

const fence = (lines: string[]) => `\`\`\`mermaid\n${lines.join('\n')}\n\`\`\``;

function Section(props: { id: string; title: string; lines: string[] }) {
  return (
    <section data-testid={props.id} class="space-y-2">
      <h2>{props.title}</h2>
      <StaticMarkdown markdown={fence(props.lines)} />
    </section>
  );
}

function Fixture() {
  document.documentElement.dataset.touchDevice = String(isTouchDevice());
  return (
    <StaticMarkdownContext>
      <main class="h-dvh overflow-y-auto p-6 bg-page text-ink max-w-2xl space-y-6">
        <h1 class="text-xl font-medium">Mermaid code previews</h1>
        <Section id="flowchart" title="Flowchart" lines={FLOWCHART} />
        <Section id="broken" title="Syntax error" lines={BROKEN} />
        <For each={Object.entries(HOSTILE_DIAGRAMS)}>
          {([id, lines]) => <Section id={id} title={id} lines={lines} />}
        </For>
        <For each={Object.entries(EXTERNAL_DIAGRAMS)}>
          {([id, lines]) => <Section id={id} title={id} lines={lines} />}
        </For>
        <For each={Object.entries(SEQUENCE_DIAGRAMS)}>
          {([id, lines]) => <Section id={id} title={id} lines={lines} />}
        </For>
        <For each={Object.entries(UNSUPPORTED_TYPE_DIAGRAMS)}>
          {([id, lines]) => <Section id={id} title={id} lines={lines} />}
        </For>
      </main>
    </StaticMarkdownContext>
  );
}

render(() => <Fixture />, document.getElementById('root')!);

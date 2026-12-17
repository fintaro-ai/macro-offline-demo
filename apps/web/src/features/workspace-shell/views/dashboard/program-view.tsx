/**
 * Renders a dashboard program (the original renders it with OpenUI's
 * `Renderer`): parses it, asks each `Query(...)` tool for its data, and
 * draws the root `Dashboard` from the building blocks. A statement that is
 * not complete yet (while a program is revealed) is left out. Tiles keep
 * their place by statement name, so data arriving or a reorder doesn't
 * remount them.
 */
import { useQueries } from '@tanstack/solid-query';
import { createMemo, For, Match, Show, Switch } from 'solid-js';
import { BrainSearch } from '../../components/brain/brain-search';
import {
  Balken,
  DashboardHeader,
  Fortschritt,
  Kachel,
  Kennzahl,
  Linie,
  Liste,
  Notiz,
  optionalText,
  Ring,
  Tabelle,
  text,
  Zeitleiste,
} from '../../components/dashboard/blocks';
import {
  type BlockNode,
  callId,
  createEvaluator,
  isBlockNode,
  parseProgram,
  type ToolCall,
  toolCalls,
} from '../../core/dashboard/program';
import { useOpenWorkspacePage } from '../../primitives/navigation';
import { dashboardToolOptions } from '../../queries/dashboard/dashboard';

function sameCalls(a: ToolCall[], b: ToolCall[]) {
  return a.map(callId).join('|') === b.map(callId).join('|');
}

function sameKeys(a: string[], b: string[]) {
  return a.join('|') === b.join('|');
}

export function ProgramView(props: { program: string }) {
  const openPage = useOpenWorkspacePage();
  const program = createMemo(() => parseProgram(props.program));
  const calls = createMemo(() => toolCalls(program()), [], {
    equals: sameCalls,
  });
  const results = useQueries(() => ({
    queries: calls().map((call) => dashboardToolOptions(call)),
  }));

  function data(call: ToolCall): unknown {
    const index = calls().findIndex((c) => callId(c) === callId(call));
    const query = index === -1 ? undefined : results[index];
    if (!query || query.isPending || query.isError) return undefined;
    return query.data;
  }

  const root = createMemo(() => {
    const evaluator = createEvaluator(program(), {
      query: (call, fallback) => data(call) ?? fallback,
    });
    const value = evaluator.statement('root');
    return isBlockNode(value) && value.name === 'Dashboard' ? value : undefined;
  });

  const tiles = () => {
    const kacheln: unknown = root()?.props.kacheln;
    return (Array.isArray(kacheln) ? kacheln : []).filter(isBlockNode);
  };
  const keys = createMemo(() => tiles().map((tile) => tile.key), [], {
    equals: sameKeys,
  });

  return (
    <Show when={root()}>
      {(dashboard) => (
        <div>
          <DashboardHeader
            titel={text(dashboard().props.titel)}
            untertitel={optionalText(dashboard().props.untertitel)}
          />
          <div class="grid grid-cols-12 gap-4">
            <For each={keys()}>
              {(key) => (
                <Show when={tiles().find((tile) => tile.key === key)}>
                  {(node) => (
                    // `contents` keeps the tile in the grid; the name lets the
                    // page jump to a tile it just added
                    <div class="contents" data-kachel={key}>
                      <Block node={node()} onOpen={openPage} />
                    </div>
                  )}
                </Show>
              )}
            </For>
          </div>
        </div>
      )}
    </Show>
  );
}

function Block(props: { node: BlockNode; onOpen: (page: string) => void }) {
  const p = () => props.node.props;
  return (
    <Switch>
      <Match when={props.node.name === 'Kennzahl'}>
        <Kennzahl p={p()} onOpen={props.onOpen} />
      </Match>
      <Match when={props.node.name === 'Linie'}>
        <Linie p={p()} />
      </Match>
      <Match when={props.node.name === 'Balken'}>
        <Balken p={p()} />
      </Match>
      <Match when={props.node.name === 'Ring'}>
        <Ring p={p()} />
      </Match>
      <Match when={props.node.name === 'Tabelle'}>
        <Tabelle p={p()} onOpen={props.onOpen} />
      </Match>
      <Match when={props.node.name === 'Liste'}>
        <Liste p={p()} />
      </Match>
      <Match when={props.node.name === 'Fortschritt'}>
        <Fortschritt p={p()} />
      </Match>
      <Match when={props.node.name === 'Zeitleiste'}>
        <Zeitleiste p={p()} />
      </Match>
      <Match when={props.node.name === 'Notiz'}>
        <Notiz p={p()} />
      </Match>
      <Match when={props.node.name === 'Wissen'}>
        <Kachel
          titel={text(p().titel)}
          breite={optionalText(p().breite)}
          standard="l"
        >
          <BrainSearch filter={{}} />
        </Kachel>
      </Match>
    </Switch>
  );
}

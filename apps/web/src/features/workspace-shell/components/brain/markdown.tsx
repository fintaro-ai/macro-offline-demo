import { For, type JSX } from 'solid-js';

/** Stands in for the pipe of a [[path|title]] link while a row is split. */
const LINK_PIPE = '\u0001';

/** Splits a table row into cells — pipes inside [[path|title]] do not count. */
function rowCells(row: string) {
  const guarded = row.replace(
    /\[\[([^\]|]+)\|([^\]]+)\]\]/g,
    `[[$1${LINK_PIPE}$2]]`
  );
  return guarded
    .split('|')
    .slice(1, -1)
    .map((c) => c.split(LINK_PIPE).join('|').trim());
}

function inline(text: string): JSX.Element {
  return (
    <For each={text.split(/(\*\*[^*]+\*\*|\[\[[^\]]+\]\])/g)}>
      {(part) => {
        if (part.startsWith('**')) return <b>{part.slice(2, -2)}</b>;
        if (part.startsWith('[['))
          return (
            <span class="text-ws-accent-readable">
              {part.slice(2, -2).split('|').pop()}
            </span>
          );
        return part;
      }}
    </For>
  );
}

type Block =
  | { kind: 'table'; rows: string[][] }
  | { kind: 'heading' | 'item' | 'text'; text: string };

function blocks(md: string): Block[] {
  const lines = md.split('\n');
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\|/.test(line)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\|/.test(lines[i])) {
        if (!/^\|\s*-/.test(lines[i])) rows.push(rowCells(lines[i]));
        i++;
      }
      out.push({ kind: 'table', rows });
      continue;
    }
    if (/^#{1,3} /.test(line))
      out.push({ kind: 'heading', text: line.replace(/^#+ /, '') });
    else if (/^(- |\d+\. )/.test(line))
      out.push({ kind: 'item', text: line.replace(/^(- |\d+\. )/, '') });
    else if (line.trim()) out.push({ kind: 'text', text: line });
    i++;
  }
  return out;
}

/** Small Markdown renderer for brain notes (headings, lists, tables, bold, [[links]]). */
export function NoteMarkdown(props: { source: string }) {
  return (
    <For each={blocks(props.source)}>
      {(block) => {
        if (block.kind === 'table')
          return (
            <table class="w-full text-sm">
              <tbody>
                <For each={block.rows}>
                  {(row, k) => (
                    <tr
                      class={
                        k()
                          ? 'border-t border-ws-line'
                          : 'text-xs text-ws-muted'
                      }
                    >
                      <For each={row}>
                        {(cell) => <td class="py-1.5 pr-3">{inline(cell)}</td>}
                      </For>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          );
        if (block.kind === 'heading')
          return <h3 class="pt-2 font-semibold">{inline(block.text)}</h3>;
        if (block.kind === 'item')
          return <p class="pl-4 -indent-3">• {inline(block.text)}</p>;
        return <p>{inline(block.text)}</p>;
      }}
    </For>
  );
}

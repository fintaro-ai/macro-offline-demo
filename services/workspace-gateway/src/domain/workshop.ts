/**
 * The workshop's reads: which entries a person sees and which tools they
 * may give an agent. Ported from the demo backend (`lib/manufaktur.ts`).
 * Every workshop write is `POST /manufaktur`, group D (accepting hires the
 * agent in Paperclip).
 */
import type {
  Trigger,
  WorkshopEntry,
} from '../../../../apps/web/src/features/workspace-shell/components/work/model/workshop';
import type { Caller } from '../identity/caller';
import { darf } from '../identity/rights';
import { mayUseTool, TOOLS } from './dashboard/tools';

const WORKSHOP_KEY = 'manufaktur';

export const AUSLOESER_TEXT: Record<Trigger, string> = {
  'auf-zuruf': 'auf Zuruf (Chat, Aufgabe)',
  taeglich: 'täglich um 7:00',
  'bei-eingang': 'bei neuer E-Mail/neuem Dokument',
};

/** Own entries, everything submitted (acceptors), and every accepted one. */
export function visibleEntries(caller: Caller): WorkshopEntry[] {
  const p = caller.persona;
  const abnehmen = darf(p, 'agenten:abnehmen');
  return caller.store
    .read<{ eintraege: WorkshopEntry[] }>(WORKSHOP_KEY, { eintraege: [] })
    .eintraege.filter(
      (entry) =>
        entry.autor.id === p.id ||
        (abnehmen && entry.status !== 'entwurf') ||
        entry.status === 'abgenommen'
    );
}

/** The data sources the person may give an agent (not the brain's own). */
export function toolChoice(caller: Caller) {
  return TOOLS.filter(
    (tool) => !tool.name.startsWith('brain_') && mayUseTool(caller, tool)
  ).map((tool) => ({ name: tool.name, text: tool.label }));
}

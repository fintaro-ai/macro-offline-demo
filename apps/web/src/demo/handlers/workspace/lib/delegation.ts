/**
 * A task for an agent of one's own team: creates a task in the digital team
 * and confirms it in the agent room (the chat → agent bridge).
 */
import { chatZustellung } from './chat-zustellung';
import { paperclip } from './paperclip';
import type { Persona } from './personas';
import { teamAgenten } from './team';

export function anAgentDelegieren(
  p: Persona,
  agentId: string,
  text: string
): { meldung: string; raum?: string } {
  const t = text.trim().slice(0, 300);
  if (!t)
    throw new Error('Bitte beschreiben Sie kurz, was erledigt werden soll.');
  const { roh, firmaId } = teamAgenten(p);
  const agent = roh.find((a) => a.id === agentId);
  if (!firmaId || !agent)
    throw new Error('Diesen Agenten gibt es in Ihrem Team nicht.');
  const aufgabe = paperclip().aufgabeAnlegen(firmaId, {
    title: t.length > 90 ? `${t.slice(0, 87)}…` : t,
    description: `Von ${p.name} (${p.abteilung || 'Team'}) über den Arbeitsplatz:\n\n${t}`,
    assigneeAgentId: agent.id,
    priority: 'medium',
  });
  const nr = aufgabe.identifier ?? aufgabe.id.slice(-6);
  const bestaetigung = `Aufgabe ${nr} angelegt: „${aufgabe.title}“. Ich melde mich hier, sobald ich fertig bin.`;
  // The task exists. If the chat fails afterwards, still report success, or
  // it would be sent twice; without a chat there is no room to open.
  try {
    const raum = chatZustellung()?.anAgenten(
      p,
      { id: agent.id, name: agent.name },
      t,
      bestaetigung
    );
    return {
      meldung: `${agent.name} hat die Aufgabe übernommen (${nr}).`,
      ...(raum ? { raum } : {}),
    };
  } catch {
    return {
      meldung: `${agent.name} hat die Aufgabe übernommen (${nr}). Die Bestätigung im Chat ließ sich gerade nicht senden.`,
    };
  }
}

/** Finds an @agent mention in a message (e.g. „@Vertriebs-Agent“). */
export function erwaehnterAgent(
  p: Persona,
  text: string
): { id: string; name: string } | null {
  if (!text.includes('@')) return null;
  const { roh } = teamAgenten(p);
  const a = roh.find((x) =>
    new RegExp(
      `@${x.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\wäöüß-])`,
      'i'
    ).test(text)
  );
  return a ? { id: a.id, name: a.name } : null;
}

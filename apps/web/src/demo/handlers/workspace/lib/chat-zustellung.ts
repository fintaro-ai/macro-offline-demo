/**
 * How tasks reach people and agents through the chat. The chat area plugs
 * its rooms in here (`chatAnbinden`); until it does, tasks are still created
 * and only the chat message is missing.
 */
import type { Persona } from './personas';

export interface ChatZustellung {
  /** A task for a colleague, as a message in the direct room (`📌 Aufgabe für dich: …`). */
  anKollegen(
    p: Persona,
    kollege: { id: string; name: string; userId?: string },
    text: string
  ): void;
  /**
   * A delegation to an agent: the person's message and the agent's
   * confirmation in the agent room. Returns the room id.
   */
  anAgenten(
    p: Persona,
    agent: { id: string; name: string },
    text: string,
    bestaetigung: string
  ): string;
}

let zustellung: ChatZustellung | null = null;

export function chatAnbinden(z: ChatZustellung): void {
  zustellung = z;
}

export function chatZustellung(): ChatZustellung | null {
  return zustellung;
}

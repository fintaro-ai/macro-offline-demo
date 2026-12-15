/** The admin cockpit's read (`GET /workspace/lage`): what the page showed. */
export interface CockpitState {
  /** The team's name, else the person's department. */
  team: string;
  /** Whether the digital team is set up. */
  firma: boolean;
  agenten: { id: string; name: string; arbeitet: boolean; aufgabe?: string }[];
  /** The team's tasks, newest first, at most eight. */
  aufgaben: {
    id: string;
    title: string;
    agent: string;
    status: string;
    createdAt: string;
  }[];
  aufgabenGesamt: number;
  inArbeit: number;
  /** The team agents' log, at most ten entries. */
  protokoll: {
    id: string;
    agent: string;
    aktion: string;
    titel?: string;
    createdAt: string;
  }[];
  /** Agents waiting in the sandbox for an approval this person may give. */
  sandboxWartet: { id: string; agent: string; freigabe: string }[];
  /** Open knowledge approvals this person may decide. */
  wissenOffen: number;
  /** Entries waiting for acceptance; null without the right to accept. */
  abnahmen: number | null;
  /** Open approvals of the digital team; null outside the IT. */
  teamFreigaben: number | null;
  /** Whether the person may watch the agents (sandbox page). */
  sandbox: boolean;
  /** The other members of the person's department; null without a department. */
  kollegen:
    | {
        id: string;
        name: string;
        foto?: string;
        farbe: string;
        status: 'da' | 'besprechung' | 'fokus' | 'weg';
        statusText?: string;
      }[]
    | null;
}

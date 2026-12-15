/**
 * The communication page's own data over `/workspace/chat/…`, in the shapes
 * the original's `api/chat/*` routes answer. The rooms, their messages and
 * sending in them are Macro's own channels (`@queries/channel`,
 * `@queries/messages`), not these.
 */

/** A note of the brain an answer comes from. */
export type AssistantSource = {
  titel: string;
  pfad: string;
  autor: string;
  aktualisiert: string;
};

/** „Merk dir …“: knowledge suggested to the brain, waiting for approval. */
export type AssistantSuggestion = {
  id: string;
  titel: string;
  bereich: string;
  art: string;
  sichtbar: number;
};

/** One message in the conversation with the assistant (the brain). */
export type AssistantMessage = {
  id: string;
  von: 'ich' | 'assistent';
  text: string;
  zeit: string;
  quellen?: AssistantSource[];
  vorschlag?: AssistantSuggestion;
};

/** What the page shows above the chat: the areas and projects the assistant answers from. */
export type ChatPageData = {
  bereiche: string[];
  projekte: string[];
  /** The example questions whose answer the viewer may read (`angebot`, `projekt`, `nachlass`, `urlaub`). */
  beispiele: string[];
  /** The agents of the digital team on the viewer's team. */
  agenten: WorkspaceAgent[];
};

/**
 * An agent of the digital team. `macro`: it is also a Macro agent teammate,
 * so its room is the direct message with it. Otherwise its room is a private
 * Macro channel of the viewer (`raum`), made with the first task.
 */
export type WorkspaceAgent = {
  id: string;
  name: string;
  macro?: boolean;
  raum?: string;
};

/** After a message went out in a Macro room: whether an agent took it as a task. */
export type RoomPostResult = {
  ok: boolean;
  meldung?: string;
  /** The agent's room, when the message went to an agent. */
  raum?: string;
};

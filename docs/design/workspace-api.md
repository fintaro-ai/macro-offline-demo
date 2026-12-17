# Workspace API: the `/workspace` interface behind the workspace shell

Status: specification for implementation. Describes every `/workspace` route
the workspace shell (`apps/web/src/features/workspace-shell`) calls, as the
offline demo answers it today (`apps/web/src/demo/handlers/workspace`). The
demo is the de-facto contract: a backend that answers these shapes runs the
shell unchanged.

Reference implementation: [`services/workspace-gateway`](../../services/workspace-gateway/README.md) (group A built, groups B–E answer 503 until their systems are connected; `GET /team` and `GET /insel` answer without agents instead, see their sections).

## Target architecture

```
browser: Macro web app + workspace shell
   │  /workspace/*  (Macro session)              │  Macro's own APIs
   ▼                                             ▼  (channels, people, team, auth)
workspace gateway (new service) ──────────────► Macro backend (unchanged)
   │        │            │              │
   ▼        ▼            ▼              ▼
 brain   SyncLogin    Paperclip    sandbox control
 (Second (identity,   (agents,     (agent screens)
 Brain)  tenants,     tasks,
         roles)       approvals)
```

- The gateway serves `/workspace/*`, keeps its own small store and calls the
  external systems. Macro's backend stays untouched; the gateway uses Macro's
  existing APIs for chat rooms, people, team membership and bots.
- App-near parts belong to the frontend side: session check, presence, the
  gateway's own store, live updates and rights. Core systems (brain, Paperclip,
  sandbox control) and identity (SyncLogin) are owned by their teams.

## Conventions

| Topic | Rule |
| --- | --- |
| Base path | `SERVER_HOSTS['workspace-gateway']` (`apps/web/src/lib/service-clients/service-storage/workspace.ts`): `/workspace` on the gateway host (hosted), on the page's origin (self-hosted `same-origin` bundles), `/dss/workspace` in the offline demo. The gateway serves the `/workspace` prefix itself, so a proxy forwards it unstripped. The typed service URL follows when the gateway is registered (see open questions). |
| Auth | The signed-in Macro session: cookies (`credentials: 'include'`) or `Authorization: Bearer <Macro token>` when bearer auth is on. The gateway validates it against Macro and resolves the person (below). Agent users are refused like signed-out users. |
| 401 | No valid session, or the session belongs to an agent: `{ "error": "Nicht angemeldet" }`. The client refreshes the token once and retries. |
| 403 | Signed in but the right, screen or role is missing. The IT pages and the work pages (dashboard setup, sandbox, cockpit, workshop, delivery notes) show a no-access state on `FORBIDDEN`; brain, knowledge approvals, the knowledge net, the dashboard and chat show their generic error state. |
| Errors | JSON `{ "error": string }`, sometimes with extra fields (`fehler`, `vonHand`). The client keeps only the status, not the text; texts are German and user-facing. |
| Status codes used | 200, 400 (invalid input or refused action), 401, 403, 404, 409, 413, 422 (photo not readable), 500 (uncaught error, e.g. malformed JSON on some IT writes), 502 (an upstream system failed). |
| Bodies | JSON. Writes send `{}` when there is no body. Most routes treat a missing or malformed body as `{}`; the gateway should answer 400 for malformed JSON everywhere. |
| Field names | German, as in the original API (`abteilung`, `freigabe` …). Keep them; the frontend types (`queries/*/types.ts`, `core/shell-types.ts`) use them. Data values (names, titles, notes) are data, not translated. |
| Tracing | Accept and propagate W3C `traceparent` (the client sends it); record person, team, agent and session ids as span fields, never message text. |
| Live updates | None are pushed today. The client polls the island (12 s), the sandbox wall (5 s) and the cockpit (15 s) while visible, and refetches after its own writes. |

## Identity, roles and rights (every endpoint)

Every route first resolves the **person** from the Macro session:

1. Macro user from the session (id, name, avatar; agents are refused).
2. Identity from SyncLogin: tenant, role (`Rolle`), department (`abteilung`),
   title, data areas (`gruppen`: departments and projects).
3. Rights from the gateway's rights state (`RechteStand`): the person's rights
   groups give effective rights (`rechte`); explicit approvers per brain area
   add `freigabe:<area>` / `keine-freigabe:<area>` markers to `gruppen`.

Until SyncLogin is connected the gateway keeps step 2 as a mapping table in its
own store (Macro user id → role, department, title, data areas).

Access rules used below:

| Rule | Meaning |
| --- | --- |
| `session` | Signed in (else 401). |
| `screen:X` | Session and the right `screen:X` (else 403). "`screen:A` or `screen:B`" means either. |
| `+role:R` | Also allowed for role R without the screen right. |
| `IT` | Session and role `it-admin` (else 403). |
| `right:X` | Session and the right X (`modul:lieferscheine`, `manufaktur:bauen`, `agenten:abnehmen`). |

Rights are always checked in the backend; the frontend only hides.

## Shared types

```ts
type ErrorBody = { error: string; [extra: string]: unknown };

type Rolle = 'it-admin' | 'mitarbeiter' | 'hr' | 'ausscheidend';

type ScreenId = 'chat' | 'dashboard' | 'wissen' | 'sandbox' | 'lage' | 'manufaktur';
type Recht =
  | `screen:${ScreenId}`
  | 'manufaktur:bauen'
  | 'agenten:abnehmen'
  | 'modul:lieferscheine';

/** Shell page ids (`#/workspace/<page>`). */
type SeitenId =
  | 'dashboard' | 'welcome' | 'communication' | 'brain' | 'brain-approvals'
  | 'sandbox' | 'cockpit' | 'workshop' | 'delivery-notes'
  | 'overview' | 'ceo' | 'team' | 'approvals' | 'rights' | 'order' | 'setup';

type Persona = {
  id: string;              // stable person id (today a seed key; production: SyncLogin id)
  name: string;
  vorname?: string;
  titel: string;
  abteilung: string;       // department name
  rolle: Rolle;
  gruppen?: string[];      // data areas + `freigabe:<area>` / `keine-freigabe:<area>`
  farbe: string;           // hex colour
  beschreibung?: string;
  rechte?: Recht[];
  rechtegruppen?: string[];
  userId?: string;         // Macro user id
  avatarUrl?: string | null; // persona list only
  aktiv?: boolean;           // persona list only
};

type Arbeitsweise = 'chat' | 'dashboard' | 'beides';
type Einstellungen = { abteilung?: string; arbeitsweise?: Arbeitsweise };

type Anwesenheit = 'da' | 'besprechung' | 'fokus' | 'weg';
type Kollege = {
  id: string; name: string; titel: string; foto?: string; farbe: string;
  status: Anwesenheit; statusText?: string; personaId?: string; userId?: string;
  abteilung?: string; // sent by the demo, not read by the frontend type
};

type AgentKurz = {
  id: string; name: string; titel: string;
  arbeitet: boolean; pausiert?: boolean; aufgabe?: string;
};

/** Answer of most island and team actions. */
type Meldung = { ok?: boolean; meldung?: string; error?: string };
```

Paperclip shapes, passed through as Paperclip answers them (IT pages, cockpit):

```ts
type ItAgentRole =
  | 'ceo' | 'cto' | 'cmo' | 'cfo' | 'security' | 'engineer' | 'designer'
  | 'pm' | 'qa' | 'devops' | 'researcher' | 'general';
type ItCompany = {
  id: string; name: string; description?: string | null;
  budgetMonthlyCents: number; spentMonthlyCents?: number;
  requireBoardApprovalForNewAgents?: boolean;
};
type ItAgent = {
  id: string; name: string; role: ItAgentRole; title?: string | null;
  icon?: string | null;
  status: string; // active | paused | running | error | idle | pending_approval | terminated | archived
  reportsTo: string | null; capabilities?: string | null;
  budgetMonthlyCents: number; spentMonthlyCents?: number;
  metadata?: { workspace?: { team?: string; vorlage?: string; manufaktur?: string } } | null;
};
type ItGoal = {
  id: string; title: string; description?: string | null;
  level?: 'company' | 'team' | 'agent' | 'task';
  status: 'planned' | 'active' | 'achieved' | 'cancelled'; ownerAgentId?: string | null;
};
type ItApproval = {
  id: string;
  type: 'hire_agent' | 'approve_ceo_strategy' | 'budget_override_required' | 'request_board_approval';
  status: 'pending' | 'approved' | 'rejected' | 'revision_requested';
  requestedByAgentId: string | null; payload: Record<string, unknown>;
  decisionNote: string | null; decidedByUserId?: string | null;
  decidedAt: string | null; createdAt: string;
};
type ItIssue = {
  id: string; identifier?: string; title: string; description?: string | null;
  status: string; // backlog | todo | in_progress | in_review | done | blocked | cancelled
  priority?: string; assigneeAgentId: string | null; createdAt: string; updatedAt?: string;
};
type ItDashboard = {
  agents: { active: number; running: number; paused: number; error: number };
  tasks: { open: number; inProgress: number; blocked: number; done: number };
  costs: { monthSpendCents: number; monthBudgetCents: number; monthUtilizationPercent: number };
  pendingApprovals: number;
  runActivity: { date: string; succeeded: number; failed: number; total: number }[];
};
type ItActivity = {
  id: string; action: string; actorType?: string; actorId?: string;
  agentId: string | null; details: Record<string, unknown>; createdAt: string;
};
```

A person's **team** is their department; its agents are the Paperclip agents
whose `metadata.workspace.team` is one of the department's agent teams and
whose status is not `terminated`, `pending_approval` or `archived`. The IT also
sees the CEO agent. The gateway must keep `metadata.workspace` on agents it
creates.

---

## 1. Core: profile, team, island, tools

### `GET /workspace/me`

| | |
| --- | --- |
| Purpose | The signed-in person, start page and the pages they may open. |
| Request | none |
| Response | `WorkspaceMe` |
| Access | `session` |
| Side effects | none (the demo seeds itself on the first read; not part of the contract) |
| Data source | Macro auth (user) · SyncLogin (role, department, data areas) · own store (rights, settings, whether a dashboard exists) · computed |
| Live | no (client caches 60 s) |

```ts
type WorkspaceMe = {
  persona: Persona;      // with rechte, rechtegruppen, gruppen
  startPage: SeitenId;   // see rule below
  screens: SeitenId[];   // page of each granted screen in screen order, + 'delivery-notes' with modul:lieferscheine
  istIT?: boolean;       // rolle === 'it-admin'
  einstellungen?: Einstellungen;
};
```

Start page: `it-admin` → `overview`; other non-`mitarbeiter` roles →
`dashboard`; `mitarbeiter`: `communication` when `arbeitsweise === 'chat'` and
chat is granted, else the dashboard screen (`welcome` while no dashboard is
saved), else the first granted screen, else `dashboard`.

When `/me` fails (401, 403 or 5xx), the shell skips the start redirect and the
person stays on Macro Home. A gateway should therefore answer a signed-in
person who has no workspace profile with 403, not with an empty profile.

### `GET /workspace/personas` (demo-only)

| | |
| --- | --- |
| Purpose | People one can switch to in the demo. |
| Request | none |
| Response | `{ personas: Persona[] }` (fields `id, userId, name, vorname, titel, abteilung, rolle, farbe, beschreibung, avatarUrl, aktiv`) |
| Access | none checked |
| Side effects | none |
| Data source | demo |
| Live | no |

### `POST /workspace/switch` (demo-only)

| | |
| --- | --- |
| Purpose | Sign in as another demo person; the page reloads after. |
| Request | `{ userId: string }` (Macro user id or persona id) |
| Response | `{ ok: true }` |
| Errors | 400 `Person nötig`; 404 unknown person or agent |
| Access | none checked |
| Side effects | replaces the session |
| Data source | demo |
| Live | no |

### `GET /workspace/team`

| | |
| --- | --- |
| Purpose | The team bar: the person's team members and agents. |
| Request | none |
| Response | `TeamDaten` |
| Access | `session` |
| Side effects | none |
| Data source | Macro auth (team members, users, avatars) · SyncLogin (department of each member) · presence (frontend side) · Paperclip (agents, running tasks) |
| Live | no (30 s cache); presence would benefit from push |

```ts
type TeamDaten = {
  name: string;               // department, or 'Team'
  ich: string;                // own person id
  mitglieder: Kollege[];      // Macro team without agents and without me, own department first
  agenten: AgentKurz[];       // team agents (IT: + CEO); arbeitet = running or has an in_progress task
  chat: boolean;              // screen:chat
  firmaEingerichtet: boolean; // a Paperclip company exists
};
```

Without Paperclip (no adapter, or its adapter answers 501): `mitglieder`
from the Macro team (people known to the directory; Macro's team list has no
agent flag, so the directory must not hold agent teammates), `agenten: []`,
`firmaEingerichtet: false`; no 503.

### `PUT /workspace/arbeitsplatz`

| | |
| --- | --- |
| Purpose | Save department template and way of working (welcome page). |
| Request | `{ abteilung?: 'vertrieb'\|'marketing'\|'office'\|'projekte'\|'technik'\|'gf'; arbeitsweise?: Arbeitsweise }`; invalid values are ignored |
| Response | `{ ok: true; einstellungen: Einstellungen }` |
| Access | `session` |
| Side effects | merges into the person's settings (changes `startPage`) |
| Data source | own store |
| Live | no |

### `GET /workspace/insel`

| | |
| --- | --- |
| Purpose | The island: what the digital team does and what waits for me. |
| Request | none |
| Response | `InselStand` |
| Errors | 502 `Stand gerade nicht abrufbar` |
| Access | `session` |
| Side effects | none |
| Data source | Paperclip (agents, tasks, pending approvals) · sandbox control (running/waiting sessions) · brain (open knowledge approvals) · own store (IT requests, workshop acceptances) |
| Live | **yes**: polled every 12 s while visible and on focus |

```ts
type Wartet =
  | { art: 'sandbox'; id: string; agent: string; text: string }   // needs darfSandboxFreigeben
  | { art: 'wissen'; anzahl: number; link: 'brain-approvals' }
  | { art: 'abnahme'; anzahl: number; link: 'workshop' }           // needs agenten:abnehmen
  | { art: 'paperclip'; anzahl: number; link: 'approvals' }        // IT only
  | { art: 'anfrage'; id: string; von: string; text: string; wann: string }; // IT only, max 5 open

type InselStand = {
  firma: boolean;
  agenten: { id: string; name: string; arbeitet: boolean; pausiert?: boolean; aufgabe?: string }[];
  laufend: { agent: string; aufgabe: string; schritt?: string; fortschritt?: number /* 0..1 */ } | null;
  wartet: Wartet[];
  naechste: { id: string; titel: string; agent: string; status: string }[]; // open team tasks, max 5, in_progress first
  erledigt: { id: string; titel: string; agent: string; wann: string }[];   // done team tasks, max 8, newest first
  meineAnfragen: { id: string; text: string; status: 'offen' | 'erledigt'; erledigtVon?: string }[]; // max 10
  istIT: boolean;
};
```

`darfSandboxFreigeben` = role `it-admin` or right `screen:lage`.

Without Paperclip (no adapter, or its adapter answers 501): an island at
rest, no 503: `firma: false`, `agenten: []`,
`laufend: null`, and empty `wartet`, `naechste`, `erledigt` and
`meineAnfragen` (knowledge approvals and IT requests come with the island's
composition); `istIT` from the role. `POST /insel` still answers 503.

### `POST /workspace/insel`

| | |
| --- | --- |
| Purpose | Island actions: delegate, approve/reject a sandbox step, close an IT request. |
| Request | `InselAktion` |
| Response | `Meldung` (`{ ok: true, meldung }`) |
| Errors | 400 missing fields, unknown action, empty text, unknown agent/request, no team agents; 403 approving without `darfSandboxFreigeben`, closing a request when not IT; 502 upstream failure. Today sandbox refusals through the island ("nothing waiting", "session not found") also answer 502, because the handler sorts errors by message words; `POST /sandbox` answers 400 for the same refusals, and the gateway should too |
| Access | `session` + per action as above |
| Side effects | `ziel: 'it'`: stores an IT request (max 100 kept). `ziel: 'assistent'`: picks the best-matching team agent (keywords; not the CEO) and delegates. Agent id: Paperclip task + chat messages, as `POST /team/delegieren`. `freigeben`/`ablehnen`: sandbox approval, as `POST /sandbox`. `anfrage-erledigt`: marks the request done with the IT person's name. |
| Data source | own store (IT requests) · Paperclip · Macro channels · sandbox control |
| Live | the requester sees the result on the next island poll |

```ts
type InselAktion =
  | { aktion: 'delegieren'; ziel: 'it' | 'assistent' | string /* agent id */; text: string /* ≤300 used */ }
  | { aktion: 'freigeben' | 'ablehnen'; sitzung: string /* sandbox session id */ }
  | { aktion: 'anfrage-erledigt'; id: string };
```

### `POST /workspace/team/aufgabe`

| | |
| --- | --- |
| Purpose | Send a task to a colleague of the own team. |
| Request | `{ an: string /* colleague person id */; text: string /* trimmed, ≤300 */ }` |
| Response | `{ ok: true; meldung: string }` |
| Errors | 400 empty text; 403 not on the team; 403 without `screen:chat`; 502 chat failed |
| Access | `session` + `screen:chat` |
| Side effects | posts `📌 Aufgabe für Sie: <text>` as the sender in the direct message with the colleague (created if missing) |
| Data source | Macro auth (team) · Macro channels (get-or-create DM, post message) |
| Live | Macro delivers the message live |

### `POST /workspace/team/delegieren`

| | |
| --- | --- |
| Purpose | Give a task to an agent of the own team. |
| Request | `{ agentId: string; text: string /* trimmed, ≤300 */ }` |
| Response | `{ ok: true; meldung: string; raum?: string /* agent room channel id */ }` |
| Errors | 400 missing fields, empty text, agent not on the team; 403 without `screen:chat`; 502 |
| Access | `screen:chat` |
| Side effects | Paperclip task (title ≤90 chars, description names the sender, assignee = agent, priority `medium`); in the agent's room: the person's message and the agent's confirmation. If the chat fails after the task exists, still 200 (no double task). |
| Data source | Paperclip · Macro channels (agent teammate DM, or a private channel of the person with the agent) |
| Live | Macro delivers messages live |

### `POST /workspace/werkzeuge/:name`

| | |
| --- | --- |
| Purpose | Data for one `Query(tool, args)` of a dashboard program. |
| Request | path `name`: tool name; body: tool arguments (object) |
| Response | tool result, shape per tool (table below) |
| Errors | 403 unknown tool (`Unbekanntes Werkzeug …`), 403 tool not in the person's data areas (`Kein Zugriff`) |
| Access | `screen:dashboard`; tools starting with `brain_` also with `screen:wissen` |
| Side effects | none |
| Data source | per tool (below) |
| Live | no (30 s cache) |

A tool is available when it lists `alle` or one of the person's data areas.
`GET /dashboard/page` lists the available names.

| Tool | Areas | Args | Result | Source |
| --- | --- | --- | --- | --- |
| `pipeline` | vertrieb, gf | – | `{ rows: {kunde, thema, volumen: number, phase, wahrscheinlichkeit: number}[]; gewichtet: number; ziel: number }` | CRM connector |
| `umsatz_monate` | vertrieb, it, gf | – | `{ rows: {monat, umsatz: number, plan: number}[] }` | ERP connector |
| `projekt_status` | a project area | – | `{ name, budget: number, verbraucht: number, fortschritt: number, ampel: 'gruen'\|'gelb'\|'rot', golive }` | project tool / brain |
| `meilensteine` | a project area | – | `{ rows: {titel, datum, stand}[] }` | project tool / brain |
| `risiken` | a project area | – | `{ rows: {titel, stufe}[] }` | project tool / brain |
| `meine_aufgaben` | alle | – | `{ rows: {titel, status, faellig, quelle}[] }` | task source (open) |
| `termine_heute` | alle | – | `{ rows: {zeit, titel, ort}[] }` | Macro calendar |
| `freigaben_offen` | alle | – | `{ anzahl: number; rows: {titel, art, autor, bereich}[] }` | brain |
| `wissen_neu` | alle | – | `{ rows: {titel, pfad, aktualisiert, autor}[] }` (max 6) | brain |
| `brain_suche` | alle | `{ frage: string; abteilung?: string; projekt?: string }` | `{ rows: {titel, pfad, ausschnitt}[] }` (max 5, one per note, plain text) | brain |
| `kampagnen` | vertrieb, marketing | – | `{ neu: number; rows: {kampagne, kanal, leads: number, status}[] }` | marketing connector |
| `posteingang` | alle | – | `{ rows: {betreff, von, zeit}[] }` | Macro email |
| `rechnungen_offen` | vertrieb, it, office, gf | – | `{ summe: number; anzahl: number; rows: {kunde, betrag: number, faellig, status: 'offen'\|'überfällig'}[] }` | ERP connector |
| `stoerungen` | technik, it | – | `{ rows: {anlage, meldung, stufe}[] }` | monitoring connector |
| `agenten_status` | it, gf | – | `{ rows: {name, status, ausgaben: number, budget: number}[]; offeneFreigaben: number }` | Paperclip |
| `tickets` | vertrieb, it, projekte, technik | – | `{ rows: {kategorie, anzahl: number}[]; gesamt: number }` | ticket connector |
| `uebergaben` | office | – | `{ rows: {person, rolle, abdeckung: number, gespraeche: number, austritt}[] }` | offboarding / brain |

Unlisted fields are strings. In the demo every non-brain, non-Paperclip tool
returns fixed sample data.

### `POST /workspace/demo/befuellen` (demo-only)

| | |
| --- | --- |
| Purpose | Fill the demo with a working day of the digital team. |
| Request | none |
| Response | `{ ok: true; agenten: number; aufgaben: number; anfragen: number; dashboards: string[] }` |
| Errors | 403 not IT; 409 fill failed |
| Access | `IT` |
| Side effects | replaces the demo company, tasks, sandbox sessions and IT requests; builds missing dashboards and settings |
| Data source | demo |
| Live | no |

### `POST /workspace/demo/reset` (demo-only, not called by the shell)

| | |
| --- | --- |
| Purpose | Empty the workspace state (all, or keys with given prefixes). |
| Request | `{ praefixe?: string[] }` |
| Response | `{ ok: true; geloescht: number }` |
| Errors | 403 not IT |
| Access | `IT` |
| Side effects | deletes store keys; the demo stays empty until setup or fill |
| Data source | demo |
| Live | no |

---

## 2. Dashboard

A dashboard is a **program** in the shell's dashboard language
(`features/workspace-shell/core/dashboard/program.ts`): one statement per line,
`root = Dashboard(...)` required, data via `Query("<tool>", {args}, {default})`.
The backend stores it per person with up to 20 earlier versions and validates
it with the same parser.

```ts
type DashboardVersion = { programm: string; zeit: string /* ISO */; anlass: string };
type DashboardStand = { programm: string | null; versionen: DashboardVersion[] };
type WunschChip = { id: string /* block id */; label: string; vorgeschlagen: boolean };
type ProgramError = { code: 'parse-failed' | 'unknown-component' | 'no-root'; statement?: string; message: string };
```

Reads of the dashboard (`GET /dashboard`, `/dashboard/page`, `PUT`, `DELETE`)
create the role's default dashboard on first use for a person who never had
one. After "clear all" the empty state is stored and the welcome page shows.

### `GET /workspace/dashboard` (not called by the shell)

| | |
| --- | --- |
| Purpose | The saved program, its versions and the wish chips. |
| Request | none |
| Response | `DashboardStand & { chips: WunschChip[]; ki: boolean }` |
| Access | `screen:dashboard` |
| Side effects | default dashboard on first read |
| Data source | own store · computed |
| Live | no |

### `PUT /workspace/dashboard`

| | |
| --- | --- |
| Purpose | Save a new version (after building, a change or arranging). |
| Request | `{ programm: string /* ≤50 000 chars */; anlass?: string /* ≤200, default 'Änderung' */ }` |
| Response | `DashboardStand` |
| Errors | 400 `Dashboard zu groß` (missing or too long); 400 `{ error: 'Dashboard ungültig', fehler: ProgramError[] }` (parse errors or no `root = Dashboard(`) |
| Access | `screen:dashboard` |
| Side effects | previous program becomes the newest version (max 20) |
| Data source | own store |
| Live | no |

### `DELETE /workspace/dashboard`

| | |
| --- | --- |
| Purpose | Undo (restore the newest version) or, with `?alles=1`, clear the program; the current program is kept as a version ("Vor dem Neubau"), so Undo after a rebuild brings it back. |
| Request | query `alles=1` optional |
| Response | `DashboardStand` |
| Access | `screen:dashboard` |
| Side effects | as purpose; no-op undo when there are no versions |
| Data source | own store |
| Live | no |

### `POST /workspace/dashboard/bauen`

| | |
| --- | --- |
| Purpose | Generate a program: a new one from wishes, or a change from one sentence. Does not save. |
| Request | `BauAnfrage` |
| Response | `BauErgebnis` |
| Access | `screen:dashboard` |
| Side effects | none |
| Data source | computed (rules); a language model when available (`quelle` then not `demo`) |
| Live | the original streamed the program; the shell reveals a whole answer statement by statement |

```ts
type BauAnfrage =
  | { modus: 'neu'; wuensche: string[] /* block ids */; freitext: string }
  | { modus: 'aendern'; programm: string; wunsch: string };
type BauErgebnis = {
  programm: string;
  art: 'voll' | 'patch';   // demo always 'voll'
  antwort: string | null;  // reply text for a change
  quelle: string;          // 'demo' for the rule generator
};
```

### `GET /workspace/dashboard/page`

| | |
| --- | --- |
| Purpose | What the dashboard page needs. |
| Request | none |
| Response | `DashboardPage` |
| Access | `screen:dashboard` |
| Side effects | default dashboard on first read |
| Data source | own store · computed (tools from data areas) |
| Live | no; refetched after save/undo/clear |

```ts
type DashboardPage = {
  programm: string | null;        // null: send to the welcome page
  versionen: number;
  werkzeuge: string[];            // available tool names
  ki: boolean;                    // a language model is configured
  labels: Record<string, string>; // block id → label
  vorschlaege: string[];          // up to 4 labels of blocks not on the dashboard
};
```

### `GET /workspace/dashboard/welcome`

| | |
| --- | --- |
| Purpose | What the welcome page (onboarding of the dashboard) needs. |
| Request | none |
| Response | `WelcomePage` |
| Access | `screen:dashboard` |
| Side effects | none |
| Data source | own store (settings) · SyncLogin (department) · computed |
| Live | no |

```ts
type AbteilungsVorlage = { id: string; label: string; beschreibung: string; bloecke: string[] };
type WelcomePage = {
  vorname: string;
  titel: string;
  chips: WunschChip[];
  werkzeuge: string[];
  ki: boolean;
  abteilungStart: string;          // saved template id, else derived from the department
  weiseStart: Arbeitsweise | null;
  chat: boolean;                   // screen:chat
  abteilungen: AbteilungsVorlage[];
};
```

---

## 3. Brain (Second Brain)

Every note belongs to one department (`bereich`, its top folder) and to zero or
more projects. A person sees a note when they are in its department or in one
of its projects. A department's approvers release proposals; four-eyes areas
need two different approvers. The gateway passes the person (`id`, `name`,
`gruppen` with approver markers) to the brain; the brain filters.

```ts
type BrainBereich = { id: string; titel: string; dateien: number; darfFreigeben: boolean; voll?: boolean };
type BrainProjekt = { id: string; titel: string; dateien: number };
type BrainZuletzt = { pfad: string; titel: string; aktualisiert: string; autor: string; bereich?: string; projekte?: string[] };
type BrainStart = { bereiche: BrainBereich[]; projekte?: BrainProjekt[]; zuletztGeaendert: BrainZuletzt[]; hinweis: string };
type BrainEintrag = { pfad: string; typ: 'ordner' | 'datei'; titel?: string };
type BrainNote = {
  pfad: string; bereich: string; projekte?: string[]; titel: string; autor: string;
  aktualisiert: string; tags: string[]; inhalt: string /* markdown, no header */; quelle?: string;
  abteilungTitel?: string; projektTitel?: Record<string, string>; // added by the gateway for `lesen`
};
type BrainHit = { pfad: string; bereich: string; projekte?: string[]; titel: string; ausschnitt: string /* plain text ≤200 */; score: number };
type BrainGrepTreffer = { pfad: string; zeile: number; text: string };

type ProposalKind = 'neu' | 'ergaenzung' | 'korrektur' | 'widerspruch';
type ProposalStatus = 'offen' | 'uebernommen' | 'abgelehnt' | 'rueckfrage' | 'zurueckgezogen';
type ProposalSource = 'chat' | 'mcp' | 'git' | 'offboarding' | 'dashboard';
type ProposalAction = 'uebernehmen' | 'ablehnen' | 'rueckfrage' | 'zuruecknehmen';
type Proposal = {
  id: string; bereich: string; projekte?: string[]; projektVorschlaege?: string[];
  pfad: string; titel: string; inhalt: string; begruendung?: string; quelle: ProposalSource;
  autor: { id: string; name: string };
  geprueftVon?: { id: string; name: string };
  ersteFreigabe?: { id: string; name: string; wann: string };
  erstellt: string;
  einschaetzung: {
    art: ProposalKind; zusammenfassung: string;
    betroffen: { pfad: string; titel: string; grund: string }[];
    empfehlung: string; risiko: 'niedrig' | 'mittel' | 'hoch';
  };
  sichtbarFuer: { id: string; name: string; titel: string }[];
  status: ProposalStatus;
  verlauf: { wann: string; wer: string; aktion: string; notiz?: string }[];
};
```

A proposal **waits for me** when it is `offen`, I may release its area, and I
am not its author, its handover checker (`geprueftVon`) or its first approver.

### `POST /workspace/brain/:tool`

| | |
| --- | --- |
| Purpose | The six brain tools. The shell calls `lesen` and `suche`; `start`, `ls`, `grep`, `vorschlagen` exist for chat, agents and future pages. |
| Request | per tool (below) |
| Response | per tool (below) |
| Errors | 404 unknown tool; 404 `lesen` not found or not visible; 400 brain refusal (unknown area, no access, path outside area …) |
| Access | `screen:chat` or `screen:wissen` `+role:hr` `+role:it-admin` |
| Side effects | `vorschlagen` creates a proposal |
| Data source | brain |
| Live | no |

| Tool | Request | Response |
| --- | --- | --- |
| `start` | `{}` | `BrainStart` |
| `ls` | `{ pfad?: string }` | `BrainEintrag[]` |
| `lesen` | `{ pfad: string }` | `BrainNote` |
| `grep` | `{ muster: string; bereich?: string }` | `BrainGrepTreffer[]` |
| `suche` | `{ frage: string; k?: number /* default 6 */; abteilung?: string; projekt?: string }` | `BrainHit[]` |
| `vorschlagen` | `{ bereich: string; projekte?: string[] /* ≤10 */; pfad?: string; titel: string /* ≤200 */; inhalt: string /* ≤10 000 */; begruendung?: string /* ≤1000 */; quelle?: 'chat' \| 'dashboard' }` | `Proposal` |

Only these fields are taken from the browser; `geprueftVon` and the like never are.

### `GET /workspace/brain/vorschlaege` (not called by the shell)

| | |
| --- | --- |
| Purpose | All proposals the person may see. |
| Request | none |
| Response | `Proposal[]` |
| Access | `screen:wissen` `+role:hr` `+role:it-admin` |
| Side effects | none |
| Data source | brain |
| Live | no |

### `POST /workspace/brain/vorschlaege`

| | |
| --- | --- |
| Purpose | Decide a proposal: release, reject, ask back, or undo a decision. |
| Request | `{ id: string; aktion: ProposalAction; notiz?: string; projekte?: string[] /* ≤10; on release sets the projects */ }` |
| Response | `Proposal` (updated) |
| Errors | demo: 403 for an unknown action and for every brain refusal (not found, no approval right, already decided, own proposal, unknown project) |
| Access | `screen:wissen` `+role:hr` `+role:it-admin`; the brain checks the approval right per area |
| Side effects | status change, history entry; release writes the note into the brain |
| Data source | brain |
| Live | other approvers see it on their next read |

### `GET /workspace/wissen/netz`

| | |
| --- | --- |
| Purpose | The knowledge net (graph of visible notes). |
| Request | none |
| Response | `KnowledgeNet` |
| Errors | 403 `Kein Zugriff` |
| Access | `screen:wissen` (no role exception) |
| Side effects | none |
| Data source | brain |
| Live | no (60 s cache) |

```ts
type KnowledgeNet = {
  knoten: { id: string /* path */; titel: string; bereich: string; projekte?: string[]; tags: string[] }[]; // max 80
  kanten: { von: string; zu: string; art: 'link' | 'tag'; grund: string }[];
};
```

### `GET /workspace/wissen`

| | |
| --- | --- |
| Purpose | The brain page: start data and counters. |
| Request | none |
| Response | `BrainPage` |
| Access | `screen:wissen` |
| Side effects | none |
| Data source | brain |
| Live | no (30 s cache) |

```ts
type BrainPage = {
  start: BrainStart;
  offen: number;      // proposals waiting for me
  eigene: number;     // my proposals still offen or rueckfrage
  freigabe: string[]; // titles of areas I may release
};
```

### `GET /workspace/freigaben/wissen`

| | |
| --- | --- |
| Purpose | The knowledge approvals page. |
| Request | none |
| Response | `ApprovalsPage` |
| Access | `screen:wissen` `+role:hr` `+role:it-admin` |
| Side effects | none |
| Data source | brain (proposals, areas, projects, approval rules) · SyncLogin (all people of the tenant with data areas) · own store (explicit approvers) |
| Live | no (30 s cache); list keeps proposal identity by `id` |

```ts
type ApprovalsPage = {
  liste: Proposal[];
  darf: Record<string, boolean>;          // area id → I may release
  bereichTitel: Record<string, string>;
  projektTitel: Record<string, string>;
  sicht: {                                 // who sees what, for "Who sees this?"
    personen: { id: string; name: string; titel: string }[];
    abteilung: Record<string, string[]>;   // area id → person ids
    projekt: Record<string, string[]>;     // project id → person ids
  };
  ich: string;
  freigeber: Record<string, { id: string; name: string }[]>; // area id → who may release
  offen: number;
};
```

---

## 4. Chat (communication page)

Rooms, messages and sending are Macro's own channels; the shell reads and
writes them through Macro directly. These routes add the conversation with the
assistant (answers from the brain) and the bridge from rooms to agents.

```ts
type AssistantSource = { titel: string; pfad: string; autor: string; aktualisiert: string };
type AssistantSuggestion = { id: string; titel: string; bereich: string; art: string; sichtbar: number };
type AssistantMessage = {
  id: string; von: 'ich' | 'assistent'; text: string; zeit: string;
  quellen?: AssistantSource[];      // max 4
  vorschlag?: AssistantSuggestion;  // after "Merk dir …"
};
type WorkspaceAgent = { id: string; name: string; macro?: boolean; raum?: string };
type ChatPageData = { bereiche: string[]; projekte: string[]; agenten: WorkspaceAgent[] };
type RoomPostResult = { ok: boolean; meldung?: string; raum?: string };
```

### `GET /workspace/chat/seite`

| | |
| --- | --- |
| Purpose | Page header: areas and projects the assistant answers from, and the team's agents with their rooms. |
| Request | none |
| Response | `ChatPageData` (`bereiche`: titles of fully visible areas; `projekte`: project titles; `agenten[].macro`: the agent is also a Macro agent teammate, its room is the DM; `raum`: the person's private agent channel, once one exists) |
| Access | `screen:chat` |
| Side effects | none |
| Data source | brain (start) · Paperclip (team agents) · Macro (agent teammates by name, channels) · own store (agent room map: person + agent → channel id) |
| Live | no (60 s cache; refetched after a room post) |

### `GET /workspace/chat`

| | |
| --- | --- |
| Purpose | The person's conversation with the assistant. |
| Request | none |
| Response | `AssistantMessage[]` (oldest first, max 60 kept) |
| Access | `screen:chat` |
| Side effects | none |
| Data source | own store |
| Live | no |

### `POST /workspace/chat`

| | |
| --- | --- |
| Purpose | Ask the assistant. "Merk dir …" / "Remember …" creates a brain proposal instead of an answer. |
| Request | `{ text: string /* trimmed, ≤4000 */ }` |
| Response | `[question: AssistantMessage, answer: AssistantMessage]` |
| Errors | 400 `Frage fehlt` |
| Access | `screen:chat` |
| Side effects | appends both messages to the history; may create a proposal (`quelle: 'chat'`) in an area the person sees fully |
| Data source | brain (search, read, propose) · language model when available · own store |
| Live | no (answer comes in the response; a model answer could stream) |

### `DELETE /workspace/chat`

| | |
| --- | --- |
| Purpose | Clear the assistant conversation. |
| Request | none |
| Response | `{ ok: true }` |
| Access | `screen:chat` |
| Side effects | empties the history |
| Data source | own store |
| Live | no |

### `POST /workspace/chat/raum`

| | |
| --- | --- |
| Purpose | Tell the gateway a message went out in a Macro room. In an agent's room, or with `@Agent` in another room, the agent takes it as a task and confirms in the room. |
| Request | `{ id: string /* Macro channel id, or 'new-agent:<agentId>' for an agent without a room; <200 chars */; text: string /* ≤4000 */ }` |
| Response | `RoomPostResult` (`{ ok: true }` when no agent is addressed) |
| Errors | 400 missing id/text, empty text, unknown agent; 403 not a participant of the channel; 403 `new-agent:` or own agent room for an agent no longer on the team; 502 |
| Access | `screen:chat` + channel participant |
| Side effects | Paperclip task; for `new-agent:` a private channel person + agent is created and returned in `raum`; for `@Agent` the agent's confirmation is posted in the room |
| Data source | Macro channels (participants, create private channel, post as agent) · Paperclip · own store (agent room map) |
| Live | Macro delivers the messages live; the shell refreshes Macro's channel list for a new `raum` |

---

## 5. Work: sandbox, cockpit, workshop, delivery notes

### Sandbox types

```ts
type SessionStatus = 'laeuft' | 'wartet' | 'pausiert' | 'uebernommen' | 'fertig' | 'fehler';
type SandboxAction = 'pausieren' | 'fortsetzen' | 'uebernehmen' | 'zurueckgeben' | 'freigeben' | 'ablehnen';
type SessionView =
  | { typ: 'demo'; szene: Scene; zeit: SceneClock } // simulated screen (demo)
  | { typ: 'live'; url: string }                    // live stream of the agent's screen
  | { typ: 'bild'; url: string };                   // latest screenshot
type SandboxSession = {
  id: string;                                       // = agent id in the demo
  agent: { id: string; name: string; titel: string };
  art: 'browser' | 'desktop';
  modus: 'sandbox' | 'lokal';
  lokalBei?: string;                                // 'lokal': whose PC
  status: SessionStatus;
  aufgabe: string;
  freigabe?: string;                                // what it waits for (status 'wartet')
  uebernommen?: { wer: string; seit: string };
  ansicht: SessionView;
  protokoll: { wann: string; wer: string; text: string }[]; // newest first, max 30
};
type SandboxState = {
  jetzt: number;            // server time, ms
  sitzungen: SandboxSession[]; // max 7
  darfFreigeben: boolean;   // darfSandboxFreigeben
  modus?: 'demo' | 'echt';  // omitted in action answers
  ich?: string;             // own name: who controls a taken-over session
};
```

`Scene` and `SceneClock` are only for the demo view
(`components/work/model/sandbox.ts`); a real backend sends `live` or `bild`.

### `GET /workspace/sandbox`

| | |
| --- | --- |
| Purpose | The wall of agent screens. |
| Request | none |
| Response | `SandboxState` |
| Access | `screen:sandbox` or `screen:lage` |
| Side effects | the demo starts a session per new visible agent |
| Data source | sandbox control (sessions, screens, control state) · Paperclip (which agents: IT all active, others their team's) |
| Live | **yes**: polled every 5 s on the wall; a live view streams from its `url` |

### `POST /workspace/sandbox`

| | |
| --- | --- |
| Purpose | Pause, resume, take over, hand back, approve or reject a session. |
| Request | `{ id: string; tun: SandboxAction }` |
| Response | `SandboxState` without `modus` |
| Errors | 400 unknown action; 400 refusals (`freigeben`/`ablehnen` without `darfSandboxFreigeben`, session not visible, nothing waiting, someone else controls, waiting for approval, nobody controls …); 403 missing screen |
| Access | control actions: `screen:sandbox`; `freigeben`/`ablehnen`: `screen:sandbox` or `screen:lage`, and `darfSandboxFreigeben` |
| Side effects | changes the session; log entry with the person's name; take over pauses the agent until hand back |
| Data source | sandbox control |
| Live | other viewers see it on their next poll |

### `GET /workspace/lage`

| | |
| --- | --- |
| Purpose | Admin cockpit: what happens now and what waits for approval. |
| Request | none |
| Response | `CockpitState` |
| Access | `screen:lage` |
| Side effects | none |
| Data source | Paperclip (agents, tasks, activity, approvals) · sandbox control · brain (open approvals) · own store (workshop) · Macro team + presence (colleagues) |
| Live | **yes**: polled every 15 s while open |

```ts
type CockpitState = {
  team: string;
  firma: boolean;
  agenten: { id: string; name: string; arbeitet: boolean; aufgabe?: string }[];
  aufgaben: { id: string; title: string; agent: string; status: string; createdAt: string }[]; // team tasks, max 8
  aufgabenGesamt: number;
  inArbeit: number;
  protokoll: { id: string; agent: string; aktion: string; titel?: string; createdAt: string }[]; // team agents only, max 10, quiet actions left out
  sandboxWartet: { id: string; agent: string; freigabe: string }[]; // [] without darfSandboxFreigeben
  wissenOffen: number;
  abnahmen: number | null;      // null without agenten:abnehmen
  teamFreigaben: number | null; // pending Paperclip approvals; null outside the IT
  sandbox: boolean;             // screen:sandbox
  kollegen: { id: string; name: string; foto?: string; farbe: string; status: Anwesenheit; statusText?: string }[]; // own department, else all
};
```

### Workshop types

```ts
type Trigger = 'auf-zuruf' | 'taeglich' | 'bei-eingang';
type WorkshopEntry = {
  id: string; art: 'agent' | 'skill'; name: string; auftrag: string;
  ausloeser: Trigger; werkzeuge: string[]; budgetEuro: number; team: string;
  autor: { id: string; name: string; abteilung: string };
  status: 'entwurf' | 'zur-abnahme' | 'abgenommen' | 'zurueckgegeben';
  test?: { wann: string; eingabe: string; ergebnis: string; ki: boolean };
  abnahme?: { wer: { id: string; name: string }; wann: string; notiz?: string; wie?: string };
  agentId?: string;                          // Paperclip agent after acceptance
  inAbnahme?: { wer: string; seit: string }; // acceptance lock
  verlauf: { wann: string; wer: string; aktion: string; notiz?: string }[];
  erstellt: string;
};
type WorkshopPage = {
  eintraege: WorkshopEntry[];  // own, all non-drafts for acceptors, all accepted
  werkzeuge: { name: string; text: string }[]; // tools the person may give (no brain_*)
  bauen: boolean;              // manufaktur:bauen
  abnehmen: boolean;           // agenten:abnehmen
  firma: boolean;
  ich: string;
  ausloeser: Record<Trigger, string>;
};
type WorkshopCommand =
  | { tun: 'speichern'; id?: string; art: 'agent' | 'skill'; name: string /* 3–60 */;
      auftrag: string /* 15–2000 */; ausloeser: Trigger; werkzeuge: string[] /* ≤8, allowed only */;
      budgetEuro: number /* clamped 5–200, default 20 */ }
  | { tun: 'probelauf'; id: string; eingabe: string /* ≤600 */ }
  | { tun: 'einreichen' | 'zurueckholen' | 'loeschen'; id: string }
  | { tun: 'zurueckgeben'; id: string; notiz: string /* required, ≤500 */ }
  | { tun: 'abnehmen'; id: string; notiz: string; wie: string /* ≤40 */ };
```

### `GET /workspace/manufaktur` (not called by the shell)

| | |
| --- | --- |
| Purpose | Visible workshop entries. |
| Request | none |
| Response | `{ eintraege: WorkshopEntry[] }` |
| Access | `screen:manufaktur` |
| Side effects | none |
| Data source | own store |
| Live | no |

### `GET /workspace/manufaktur/seite`

| | |
| --- | --- |
| Purpose | The workshop page. |
| Request | none |
| Response | `WorkshopPage` |
| Access | `screen:manufaktur` |
| Side effects | none |
| Data source | own store · computed (tools) · Paperclip (`firma`) |
| Live | no (refetched after every action) |

### `POST /workspace/manufaktur`

| | |
| --- | --- |
| Purpose | Every workshop action: save, test run, submit, recall, delete, return, accept. |
| Request | `WorkshopCommand` |
| Response | `{ eintrag: WorkshopEntry \| null }` (`null` after delete) |
| Errors | 400 validation and state (name/task too short, already submitted, no test run, not waiting for acceptance, accepted entries are removed by the IT, return without note, locked, digital team not set up); 403 (`manufaktur:bauen` missing for save/test/submit; only the author may submit/recall/delete; `agenten:abnehmen` missing; four-eyes: no acceptance of own entries); 404 not found or not visible |
| Access | `screen:manufaktur` + per action |
| Side effects | own store; `probelauf` stores a test result (rule text; a model when available); `abnehmen` of an `agent` hires it in Paperclip (name, title `Manufaktur`, task, budget, `metadata.workspace` with team, template `manufaktur`, entry id, builder, acceptor) and approves the hire approval if one is created |
| Data source | own store · Paperclip (on accept) |
| Live | acceptors see new submissions via island/cockpit counters |

### Delivery note types

```ts
type NotePosition = { artikel: string; bezeichnung: string; menge: number; einheit: string };
type PurchaseOrder = { nummer: string; lieferant: string; datum: string; projekt?: string; positionen: NotePosition[] };
type Deviation = 'ok' | 'zu-wenig' | 'zu-viel' | 'nicht-bestellt' | 'fehlt';
type NoteMatch = {
  bestellung?: PurchaseOrder;
  zeilen: { artikel: string; bezeichnung: string; einheit: string; bestellt: number; geliefert: number; art: Deviation }[];
  abweichungen: number;
};
type DeliveryNote = {
  id: string; lieferant: string; nummer: string; datum: string; bestellnummer: string;
  positionen: NotePosition[]; quelle: 'beispiel' | 'foto'; bild?: string;
  gelesenVon: 'ki' | 'beispiel' | 'hand';
  status: 'erfasst' | 'gebucht' | 'rueckfrage';
  erfasst: { wer: string; wann: string };
  gebucht?: { wer: string; wann: string; teilweise: boolean };
  rueckfrage?: { wer: string; wann: string; text: string };
};
type NoteHead = Pick<DeliveryNote, 'lieferant' | 'nummer' | 'datum' | 'bestellnummer' | 'positionen'>;
type DeliveryNotesState = {
  liste: (DeliveryNote & { abgleich: NoteMatch })[];
  bestellungen: PurchaseOrder[];
  beispiele: { id: string; titel: string; bild: string }[];
  kiLesen?: boolean;   // a vision model reads photos
  neu?: string;        // id of the note just created
};
type DeliveryNoteCommand =
  | { tun: 'beispiel'; id: string }
  | { tun: 'foto'; bild: string /* data:image/(jpeg|png|webp);base64,…, ≤3 500 000 chars */ }
  | { tun: 'hand'; daten: NoteHead }
  | { tun: 'speichern'; id: string; daten: NoteHead }
  | { tun: 'buchen'; id: string };
```

The match rule (`orderFor`, `matchNote` in `components/work/model/delivery-notes.ts`)
is shared: the page shows it live and the backend books with the same rule.

### `GET /workspace/lieferscheine`

| | |
| --- | --- |
| Purpose | Delivery notes, open purchase orders and examples. |
| Request | none |
| Response | `DeliveryNotesState` |
| Access | `right:modul:lieferscheine` |
| Side effects | none |
| Data source | own store (notes) · ERP (purchase orders; demo: fixed list) |
| Live | no |

### `POST /workspace/lieferscheine`

| | |
| --- | --- |
| Purpose | Add from an example, read a photo, enter by hand, correct, book goods receipt. |
| Request | `DeliveryNoteCommand` |
| Response | `DeliveryNotesState` (with `neu` after `beispiel` and `hand`) |
| Errors | 400 unknown action/example, not a JPG/PNG/WebP data URL, neither supplier nor number, already booked, no positions, not found; 413 photo too large; 422 `{ error, vonHand: true }` photo could not be read (always in the demo: no vision model) |
| Access | `right:modul:lieferscheine` |
| Side effects | creates/changes notes; `buchen` sets status `gebucht` (partial when deviations); photos are not kept |
| Data source | own store · vision model (photo) · ERP (goods receipt) |
| Live | no |

---

## 6. IT area (level 2)

Every route: `IT` (401 signed out, 403 everyone not `it-admin`). Pages read
fresh on every mount; after any IT write the shell refetches all IT reads.

### Types

```ts
type ItCalculation = {
  paket: string; nutzer: string; datenGb: number;
  einmalig: { posten: string; euro: number }[];
  monatlich: { posten: string; euro: number }[];
  summeEinmalig: number; summeMonatlich: number;
};
type ItOrderStep = 'bestellt' | 'vorbereitet' | 'ausgeliefert' | 'installiert' | 'eingeladen';
type ItOrder = {
  nummer: string; firma: string; kalkulation: ItCalculation; bestelltVon: string;
  status: ItOrderStep; verlauf: { schritt: ItOrderStep; wann: string; wer: string }[];
};
type ItOrderPage = { bestellung: ItOrder | null; richtwerte?: boolean /* prices are placeholders */ };
type ItCeoMessage = {
  id: string; von: 'mensch' | 'ceo'; text: string; zeit: string;
  aktionen?: { typ: 'aufgabe' | 'freigabe' | string; text: string }[];
};
type ItRightsGroup = { id: string; name: string; beschreibung: string; rechte: Recht[] };
type ItRightsState = {
  gruppen: ItRightsGroup[];
  personen: Record<string, { rechtegruppen: string[]; bereiche: string[] }>;
  freigeber: Record<string, string[]>; // brain area → person ids
  vierAugen: string[];                 // brain areas with two approvers
  geaendert?: { wann: string; wer: string };
  version?: number;                    // 2
};
type ItAgentTemplate = {
  id: string; name: string; rolle: ItAgentRole; titel: string; icon: string; team: string;
  aufgaben: string; budgetEuro: number; konnektoren: string[];
};
type ItConnector = { id: string; name: string; text: string; fix?: boolean };
type ItSetupPlan = {
  firma: { name: string; beschreibung: string; groesse: 50 | 100; budgetMonatEuro: number };
  teams: { name: string; personen: number; kontingentEuro: number }[];
  ziele: string[];
  ceo: { name: string; auftrag: string; budgetEuro: number };
  agenten: { vorlage: string; name: string; rolle: ItAgentRole; titel: string; icon: string;
             aufgaben: string; budgetEuro: number; team: string }[];
  konnektoren: string[];
  freigabe: { neueAgentenBrauchenFreigabe: boolean; rabattGrenzeProzent: number;
              freigeber: string[]; hardwareKey: boolean };
};
```

### `GET /workspace/it/page/overview`

| | |
| --- | --- |
| Purpose | IT overview: company, team state, approvals, tasks, activity, goals, server order. |
| Request | none |
| Response | `ItOverview` |
| Data source | Paperclip · own store (order) |
| Side effects / Live | none / no |

```ts
type ItOverview = {
  firma: ItCompany | null;      // null until setup: the page sends the IT there
  person: { vorname: string };
  modus: 'demo' | 'paperclip';  // 'demo' shows the demo fill button
  dashboard: ItDashboard | null;
  agenten: ItAgent[]; freigaben: ItApproval[]; aufgaben: ItIssue[];
  aktivitaet: ItActivity[]; ziele: ItGoal[];
  bestellung: ItOrder | null;
};
```

### `GET /workspace/it/page/ceo`

| | |
| --- | --- |
| Purpose | Header data of the chat with the CEO agent. |
| Request | none |
| Response | `{ firma: ItCompany \| null; ceoName: string \| null; ich: string /* own name */; farbe: string }` |
| Data source | Paperclip |
| Side effects / Live | none / no |

### `GET /workspace/it/ceo`

| | |
| --- | --- |
| Purpose | The conversation with the CEO agent. |
| Request | none |
| Response | `ItCeoMessage[]` (`[]` before setup) |
| Data source | own store per company (or Paperclip / the CEO agent's room, see open questions) |
| Side effects / Live | none / no |

### `POST /workspace/it/ceo`

| | |
| --- | --- |
| Purpose | Write to the CEO agent; it answers and acts (hands out a task, asks to hire an agent, reports status). |
| Request | `{ text: string }` |
| Response | `ItCeoMessage[]` (the two new messages; `aktionen` lists what it did) |
| Errors | 400 `Noch nicht eingerichtet`; 400 `Leere Nachricht` |
| Side effects | up to 3 actions: Paperclip task for the best-matching agent (by template), or a `hire_agent` approval; appends to the conversation |
| Data source | Paperclip (agents, tasks, approvals, dashboard) · language model when available (demo: rules) · own store |
| Live | no (an agent answer could stream) |

### `GET /workspace/it/page/team`

| | |
| --- | --- |
| Purpose | Team chart of the digital team. |
| Request | none |
| Response | `{ firma: ItCompany \| null; agenten: ItAgent[]; offen: Record<string, number> /* agent id → open tasks */; ziele: ItGoal[] }` |
| Data source | Paperclip |
| Side effects / Live | none / no |

### `POST /workspace/it/agent`

| | |
| --- | --- |
| Purpose | Pause/resume an agent or set its monthly budget. |
| Request | `{ id: string; pause?: boolean; budgetEuro?: number /* ≥0 */ }` |
| Response | `{ ok: true }` |
| Errors | 400 `Agent nicht gefunden` |
| Side effects | Paperclip agent status / budget |
| Data source | Paperclip |
| Live | no |

### `GET /workspace/it/page/approvals`

| | |
| --- | --- |
| Purpose | Approvals of the digital team. |
| Request | none |
| Response | `{ firma: ItCompany \| null; freigaben: ItApproval[]; agenten: { id: string; name: string }[] }` |
| Data source | Paperclip |
| Side effects / Live | none / candidate for push (new approvals) |

### `POST /workspace/it/freigaben`

| | |
| --- | --- |
| Purpose | Decide an approval. |
| Request | `{ id: string; aktion: 'approve' \| 'reject' \| 'request-revision'; notiz?: string /* ≤500 */; bestaetigt?: 'Hardware-Key' \| 'Demo ohne Key' }` (the client's text never reaches the note: `'Hardware-Key'` becomes "Hardware-Key (im Browser bestätigt)", any other non-empty value "Demo ohne Key", empty only "durch <name>") |
| Response | `ItApproval` (decided) |
| Errors | 400 unknown action; 400 not found or already decided |
| Side effects | Paperclip decision with note `<notiz> · bestätigt per <how> durch <name>`; approving `hire_agent` activates or creates the agent |
| Data source | Paperclip |
| Live | no |

`bestaetigt` is not verified: the hardware-key gesture (WebAuthn) runs in the
browser only. A deployment must verify it server-side (open questions).

### `GET /workspace/it/page/rights`

| | |
| --- | --- |
| Purpose | Rights page: rights state, people, brain areas, data areas. |
| Request | none |
| Response | `ItRightsPage` |
| Data source | own store (rights groups, approvers, four-eyes) · SyncLogin (people, roles, data areas) · brain (areas and their default approver groups) |
| Side effects / Live | none / no |

```ts
type ItRightsPage = {
  stand: ItRightsState;
  ich: string; // own id: cannot leave the IT group
  personen: { id: string; name: string; titel: string; rolle: string }[];
  brainBereiche: { id: string; titel: string; standard: string[] /* default approver groups */ }[];
  datenbereiche: { id: string; label: string; art: 'abteilung' | 'projekt' }[];
};
```

### `GET /workspace/it/rechte` (not called by the shell)

| | |
| --- | --- |
| Purpose | The rights state alone. |
| Request | none |
| Response | `ItRightsState` |
| Data source | own store · SyncLogin |
| Side effects / Live | none / no |

### `PUT /workspace/it/rechte`

| | |
| --- | --- |
| Purpose | Save the rights state. |
| Request | `ItRightsState` (whole state) |
| Response | `{ ok: true; stand: ItRightsState }` |
| Errors | 400 with the reason: invalid data; unknown/duplicate group (only the six standard groups `mitarbeitende, leitung, manufaktur, abnahme, einkauf, it`); unknown right; unknown person; unknown group or data area on a person; IT group must keep every screen; one cannot remove oneself from the IT group |
| Side effects | replaces the state; group names/descriptions come from the standard groups; unknown brain areas and unknown people in `freigeber` and `vierAugen` are dropped; sets `geaendert` |
| Data source | own store (rights groups, approvers, four-eyes) · SyncLogin (writing data areas per person = identity groups) |
| Live | affected people see new rights on their next `/me` (no push today) |

### `GET /workspace/it/page/setup`

| | |
| --- | --- |
| Purpose | Start data of the setup wizard. |
| Request | none |
| Response | `ItSetupPage` |
| Data source | Paperclip (existing company) · SyncLogin (people for the approver list, all but role `ausscheidend`) · own config (templates, connectors, goal ideas, data tiers, prices) |
| Side effects / Live | none / no |

```ts
type ItSetupPage = {
  vorhanden: string | null;  // existing company name
  vorschlag: { name: string; beschreibung: string; groesse: 50 | 100;
               teams: { name: string; personen: number; kontingentEuro: number }[] };
  ich: string;
  modus: 'demo' | 'paperclip';
  freigeberListe: { id: string; name: string; titel: string }[];
  vorlagen: ItAgentTemplate[];
  konnektoren: ItConnector[];
  zielVorschlaege: string[];
  datenstufen: number[];     // GB tiers
  datenStufeGb: number;
  richtwerte: boolean;
};
```

### `POST /workspace/it/vorschlag`

| | |
| --- | --- |
| Purpose | Setup step 3: goals, agent templates and a CEO brief from the company description. |
| Request | `{ name?: string; beschreibung?: string; groesse?: 50 \| 100 /* sent, ignored */ }` |
| Response | `{ ziele: string[] /* 3 */; agenten: string[] /* template ids */; ceoAuftrag: string; begruendung: string; quelle: 'ki' \| 'regel' }` |
| Side effects | none |
| Data source | computed from templates (demo: keyword rules, `quelle: 'regel'`) · language model when available |
| Live | no |

### `POST /workspace/it/einrichten`

| | |
| --- | --- |
| Purpose | Set up the digital team from the wizard's plan. |
| Request | `ItSetupPlan` |
| Response | `{ ok: true; firma: ItCompany; modus: 'demo' \| 'paperclip' }` |
| Errors | 400 `Plan unvollständig` (no company or CEO name) |
| Side effects | Paperclip: company (budget, board approval for new agents), CEO agent, agents with `metadata.workspace.{team, vorlage}`, goals, a CEO strategy approval carrying teams and connectors |
| Data source | Paperclip |
| Live | no |

The shell then calls `POST /it/bestellung` with the order.

### `DELETE /workspace/it/einrichten` (not called by the shell)

| | |
| --- | --- |
| Purpose | Remove the digital team (reset). |
| Request | none |
| Response | `{ ok: true }` |
| Side effects | deletes the company and everything in it |
| Data source | Paperclip |
| Live | no |

### `GET /workspace/it/kalkulation`

| | |
| --- | --- |
| Purpose | Package and price for size, data volume and agent budget. |
| Request | query `groesse=50\|100` (else 50), `datenGb` (one of `datenstufen`, else the first), `budget` (0–100 000 €/month) |
| Response | `ItCalculation` |
| Side effects | none |
| Data source | computed from the price list (own config; placeholders) |
| Live | no |

### `GET /workspace/it/bestellung`

| | |
| --- | --- |
| Purpose | The server order and its progress. |
| Request | none |
| Response | `ItOrderPage` |
| Data source | own store |
| Side effects / Live | none / progress would be reported by the vendor (open questions) |

### `POST /workspace/it/bestellung`

| | |
| --- | --- |
| Purpose | Place the server order, or (demo) move it one step on. |
| Request | `{ firma: string /* ≤120 */; groesse: 50 \| 100; datenGb: number; agentenBudget: number }` or `{ weiter: true }` |
| Response | `ItOrderPage` |
| Side effects | first order creates number `WS-<year>-<4 digits>`, status `bestellt`; a repeat order while `bestellt` replaces company and calculation, later it is kept; `weiter` advances one step and logs it |
| Data source | own store (and the vendor's ordering process) |
| Live | no |

---

## Reconciliation: routes and frontend calls

55 routes are defined; the shell calls 49 of them. Every shell call has a route.

| Defined but never called by the shell | Note |
| --- | --- |
| `POST /demo/reset` | Demo tooling and tests only. |
| `GET /dashboard` | Superseded by `GET /dashboard/page`. |
| `GET /brain/vorschlaege` | Superseded by `GET /freigaben/wissen`. |
| `GET /manufaktur` | Superseded by `GET /manufaktur/seite`. |
| `GET /it/rechte` | Superseded by `GET /it/page/rights`. |
| `DELETE /it/einrichten` | No reset button in the shell; destructive. |

Of `POST /brain/:tool`, the shell uses only `lesen` and `suche`.

Wire differences between demo answers and frontend types (all additive, no
breakage): `/team/delegieren` also returns `raum`; `/demo/befuellen` also
returns `dashboards`; Paperclip objects carry `metadata`, `decidedByUserId`,
`actorType`, `actorId`; `POST /sandbox` omits `modus`; `POST /it/vorschlag`
receives an unused `groesse`; `Persona.gruppen` carries approver markers.

Status quirks a gateway should fix: `POST /werkzeuge/:name` answers 403 for an
unknown tool (404 fits); `POST /brain/vorschlaege` answers 403 for an unknown
action and every refusal (400/404 fit, 403 only for a missing approval right);
`/it/ceo`, `/it/agent`, `/it/freigaben` and `/it/vorschlag` throw on malformed
JSON (500; answer 400), while `POST /it/bestellung` treats it as `{}` and
places an order with defaults; island sandbox refusals answer 502 (400 fits).

## Ownership proposal

Each endpoint sits in the group of the primary external system it cannot work
without; secondary systems are named in its data-source row.
Identity (SyncLogin) is needed by every endpoint through person resolution and
is handled once (see above), with a mapping table in the own store until then.

### (A) Buildable now in the gateway: own store + Macro APIs (19)

`GET /me`, `PUT /arbeitsplatz`, `POST /team/aufgabe`, `GET /dashboard`,
`PUT /dashboard`, `DELETE /dashboard`, `POST /dashboard/bauen`,
`GET /dashboard/page`, `GET /dashboard/welcome`, `GET /chat`, `DELETE /chat`,
`GET /manufaktur`, `GET /manufaktur/seite` (its `firma` flag reads the agent
orchestration API; without it the gateway answers `false`), `GET /lieferscheine`,
`POST /lieferscheine`, `GET /it/kalkulation`, `GET /it/bestellung`,
`POST /it/bestellung`, `POST /it/vorschlag`.

Caveats: purchase orders and goods receipt (`/lieferscheine`) need an ERP
connector, photo reading a vision model; building dashboards and setup
suggestions can use a language model later.

### (B) Needs the brain API (8)

`POST /brain/:tool`, `GET /brain/vorschlaege`, `POST /brain/vorschlaege`,
`GET /wissen`, `GET /wissen/netz`, `GET /freigaben/wissen`, `POST /chat`,
`POST /werkzeuge/:name`.

The brain must provide: the six tools filtered by person (department and
project membership), proposals with assessment (kind, affected notes, risk,
who will see it), decisions with four-eyes and per-area approvers, the
knowledge net. `POST /werkzeuge/:name` also needs Paperclip
(`agenten_status`), Macro calendar and email, and business connectors for most
tools.

### (C) Needs the SyncLogin API (3)

`GET /it/page/rights`, `GET /it/rechte`, `PUT /it/rechte`.

SyncLogin must provide: resolve a Macro user to tenant, role, department,
title and data areas (groups); list the tenant's people with these; read and
write a person's data-area groups; the catalogue of data areas (departments,
projects). Also used by every endpoint (person resolution),
`GET /freigaben/wissen`, `GET /it/page/setup` and `GET /dashboard/welcome`.

### (D) Needs Paperclip (19)

`GET /team`, `GET /insel`, `POST /insel`, `POST /team/delegieren`,
`GET /chat/seite`, `POST /chat/raum`, `GET /lage`, `POST /manufaktur`,
`GET /it/page/overview`, `GET /it/page/ceo`, `GET /it/page/team`,
`GET /it/page/approvals`, `GET /it/page/setup`, `GET /it/ceo`,
`POST /it/ceo`, `POST /it/agent`, `POST /it/freigaben`,
`POST /it/einrichten`, `DELETE /it/einrichten`.

Paperclip must provide: company (create, read, delete); agents (list with
status, budget, spend, `metadata.workspace`; create; pause/resume; set
budget); tasks (list, create with assignee); approvals (list, create
`hire_agent`, decide with note); activity log; goals; dashboard counters; a
CEO agent that answers a message and acts. Members of the team bar
(`GET /team`) and the cockpit's colleagues come from Macro; only the agent
parts need Paperclip.

### (E) Needs sandbox control (2)

`GET /sandbox`, `POST /sandbox`.

Sandbox control must provide per agent session: status (running, waiting for
approval with the reason, paused, taken over, finished, error), the current
task and step, a live view URL or a screenshot URL, a log; actions pause,
resume, take over, hand back, approve, reject. Also feeds `GET /insel`,
`POST /insel` (approve/reject) and `GET /lage`.

### (F) Demo-only (4)

`GET /personas`, `POST /switch`, `POST /demo/befuellen`, `POST /demo/reset`.
A deployment does not implement them. The shell shows the persona switch only
in demo mode, and the fill button only while `GET /it/page/overview` answers
`modus: 'demo'`, so the gateway answers `modus: 'paperclip'`.

Total: 19 + 8 + 3 + 19 + 2 + 4 = 55.

## Open questions for the backend owners

1. **Base URL.** The client has its own `SERVER_HOSTS` entry, `/workspace` on
   the existing gateway host or the page's origin. Open: the hosted route
   (`GatewayService`) and the typed service URL crate, at registration.
2. **Agents: Paperclip or Macro agent teammates?** The chat bridge already maps
   Paperclip agents to Macro agent teammates by name. Which system is the
   source of truth for agents, tasks and approvals, and how are ids linked
   (`metadata.workspace`, a mapping table)?
3. **Posting into Macro rooms.** How does the gateway post as the person (task
   to a colleague, message in an agent room) and as an agent (confirmation):
   forwarded user token, a service identity, channel-scoped bots or webhooks?
4. **Person id.** Which id is `Persona.id` in production (SyncLogin subject,
   Macro user id)? Rights, settings, dashboards and history are keyed by it.
5. **SyncLogin write access.** May the gateway write data-area groups
   (`PUT /it/rechte`), or does SyncLogin stay read-only and rights groups live
   only in the gateway? Who wins on conflict?
6. **Brain filtering.** Does the brain filter by the person's groups itself
   (preferred), or does the gateway filter? Is `zurueckziehen` (withdraw an own
   proposal) exposed? No route uses it today.
7. **Dashboard data tools.** Which systems answer `pipeline`, `umsatz_monate`,
   `rechnungen_offen`, `tickets`, `kampagnen`, `stoerungen`, `meine_aufgaben`,
   project tools and `uebergaben`? None of the agreed systems covers them.
8. **Sandbox views.** Live stream (`live` URL), screenshots (`bild`) or both?
   Can Macro's existing agent screen viewer (`docs/design/agent-screen.md`) be
   reused? Session id = agent id, or one agent with several sessions?
9. **Live updates.** Polling (12 s island, 5 s sandbox, 15 s cockpit) or
   push (Macro's websocket, SSE from the gateway) for island, sandbox, cockpit,
   approvals and rights changes?
10. **Language model.** Which model service serves the assistant, dashboard
    building, CEO agent and setup suggestions (`ki: true`), and may answers
    stream?
11. **Hardware key.** How is the WebAuthn confirmation of IT approvals verified
    server-side (`bestaetigt`)?
12. **Server order.** Is the order (`/it/bestellung`) a real order to a vendor
    system with reported progress, or stays it a record in the gateway?
13. **ERP.** Purchase orders and goods receipt for delivery notes: which ERP
    API, and is a vision model available for photos?
14. **Destructive reset.** Should `DELETE /it/einrichten` exist outside the
    demo at all?

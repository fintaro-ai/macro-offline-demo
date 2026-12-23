# agent-requests

An agent asking people in a channel or DM to approve a risky action, as a typed
timeline event (`agent_requested`) shown as a fixed-height card: who asks, what
makes it risky, the question, the agent's screenshot, and Approve / Decline or
the outcome. Taken from the product's feature of the same name; this copy has
the approval kind only (no credential requests).

## How it works

The channel decodes the frozen payload (`queries/decode.ts`, snake_case) and
mounts `agent-request.tsx`, which builds `AgentRequestsContext` and switches
desktop and touch views. Live state is a separate read
(`queries/approval-requests.ts`, with `state-routes.ts` as its caller); an
answer's response replaces the cached state. In the demo
`demo/handlers/channels-calls-notifications/agent-approvals.ts` answers these
routes, and with the demo tools on `context.details` links the card, open or settled, to
the request's SyncLogin page (`demo/synclogin/requests`) and shows its code.

## Scope

- Not here: the timeline → `features/channel`; the card frame →
  `features/agent-cards/components/kit`; the SyncLogin pages → `demo/synclogin`.
- Add a request kind: extend `ApprovalRequestEvent` to a union with its
  decoder, then the card's state and actions; unknown kinds fall back to the
  generic activity row.

## Gotchas

- The channel list measures a row once: every part of the card has a fixed
  height in every state, including while the state loads.
- Who may answer is the server's `canAnswer` (the people the agent asked); the
  card gates only on it and on expiry. The screenshot's frame has a fixed
  height whenever the request has one.
- Never put purpose text in spans: ids, kinds and outcomes only.

## Checks

From `apps/web`:

- `bun run test src/features/agent-requests`
- `bunx vitest run --project demo src/demo/handlers/channels-calls-notifications/agent-approvals.test.ts`

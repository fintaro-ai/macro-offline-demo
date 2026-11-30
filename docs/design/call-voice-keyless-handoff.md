# Registered backend bridge and keyless one-shot executor

DKS-481 / DKS-210, based on feature PR 2 with unchanged snapshot base
`production/voice-baseline-20261112`. This source interface is implemented; it is
not an acceptance receipt for a deployed launcher, registration or media.

The pinned livekit-agents 1.8.11 public `AgentServer` requires the backend's
`LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` and propagates them to SDK job processes.
It has no registration-token-provider API. Worker tokens and room-grant JWTs do
not replace registration. No private SDK override, dummy key or monkeypatch is
used. `backend_registrar.py` owns that signing boundary. Its SDK jobs run only
`bridge`, never `worker`, provider code or the executor. Independently launched
`executor.py` imports `worker` without constructing any `AgentServer`.

## Public entry points and capacity

See [installation contract](../INSTALL.md). `build_server(setup_fnc=...)` accepts
the public SDK setup hook. In each SDK job process that hook must populate
`JobProcess.userdata["voice_handoff"]` with `socket` (absolute Unix-socket path)
and `auth_fd` (dedicated pipe descriptor >=3). The supplied `BridgeSetup` consumes
an explicit multiprocessing `DupFd` transfer; merely inheriting an environment
variable with an FD number into an SDK subprocess is insufficient.

The CLI `backend_registrar.py --socket PATH --auth-fd FD start` builds that setup
hook. CLI `executor.py --socket PATH --auth-fd FD` consumes its independently
injected authentication pipe and a fresh owner pipe received directly from the
independent regular-session provider. The [owner-session contract](call-voice-owner-session.md)
supersedes the former environment-only owner-FD provisioning path; no owner
credential crosses SDK setup/userdata.
Only descriptor numbers and the local socket path appear in argv. Secret bytes
must arrive by anonymous pipe and EOF; authentication accepts 32–256 URL-safe
ASCII bytes with a 500 ms read bound. The two pipes must be distinct, including
their underlying inode. Owner proof retains the existing 16 KiB / 3 s bound.

Each registrar has exactly one statically configured slot, accepts one explicit
`macro-voice` dispatch, and remains reserved forever, even if acceptance or
handoff fails. Each executor accepts one identity per process lifetime. There is
no pool, spawn request, capacity fallback, successor lookup or redispatch. K8s
must reprovision **both roles**, fresh pipes/authentication and a new socket path
for another job. A stopped/unsafe executor retains its terminal receipts until
supervisor termination. No generation reuses it. Stale socket paths cause
startup failure; operator cleanup must follow confirmed teardown.

## Authenticated local transport

Only HTTP over a configured local Unix socket is implemented. There is no TCP
listener or network URL in the job. A network transport would require HTTPS and
its own reviewed configuration; it is not an available fallback. Restrictive
socket directory ownership/ACLs plus role isolation must provide the local
boundary. Socket access alone does not authorize a job.

Every POST to `/job`, `/lease` or `/revoke` authenticates a dedicated
`Authorization: Bearer` handoff secret before reading or parsing the payload.
It is neither worker Bearer, provider key, vcd login nor LiveKit signing key.
Access logging is disabled. Body size is at most 2048 bytes; body reads and
client requests are bounded at 500 ms. Unknown fields fail closed. The exact
body has only `callId`, `generation`, `dispatchId`, `roomName`, `agentName`.
UUIDs must be canonical, names nonempty bounded ASCII, agent `macro-voice`.
No full SDK job, SFU job JWT, trace metadata object, provider configuration,
owner credentials, grants, URL or signing material crosses this transport.

`X-Voice-Sequence` is a positive bounded monotone integer, starting at 1.
`/job` retries with sequence 1 return the current state without re-execution or
lease renewal. Concurrent starts reserve the slot atomically before launching.
Other identities conflict, including any changed call/generation/dispatch/room.
Lease/revoke sequences must strictly increase; stale or repeated sequences
conflict and do not renew. Receipts have exactly `identity`, `sequence`, `state`
and `Cache-Control: no-store`. Clients require the exact identity and sequence.
State is `running`, `revoking`, `stopped` or `unsafe`; every non-running state is
final for the registrar. It never retries a terminal job.

The backend sends a heartbeat every 250 ms. Executor leases expire after 2 s on
its local monotonic clock; delayed heartbeats cannot revive expiry. Authentication
failure, broken link, missing/mismatched receipt, timeout, revoke or lease expiry
ends the bridge. The executor independently fences when its lease expires,
sets the worker's external terminal signal, and reuses the existing bounded
cleanup. Revoke is immediate at the authenticated handler; cleanup completion
is confirmed only by a terminal `stopped` receipt. `revoking` is not successful
cleanup. Uncertain cleanup returns `unsafe` or exits the dedicated executor;
it does not release the backend worker lease and cannot free or reuse capacity.

Trace context is separate: only a bounded version-00 `traceparent` header is
forwarded, with no other job metadata. Client/executor boundary spans retain
only generation and categorized state. No raw exception payload is recorded.
Actual Tempo continuity remains unverified by these offline checks.

## Existing backend and media fence

The executor runs the existing `worker.entrypoint` / `run_voice`, `Controller`
and `Voice` lifecycle. Backend claim checks the persisted call, dispatch and
generation binding; the worker additionally requires the exact room and
generation in the claim/heartbeat response. Existing worker ID/control-version
CAS, independent 250 ms control polling, grant checks and monotonic generation
fences remain mandatory before provider/media allocation. Handoff acceptance
alone never authorizes media. Bridge loss during admission or refresh is checked
before media startup; running media is fenced and cleaned up by the existing
terminal path. The original [vccli/vcd contract](call-voice-vcd-contract.md)
still defines owner verification, room grants, policy acknowledgement, fenced
leave and safe release. No SDK room connect occurs in either role.

## Evidence limits

Offline tests cover actual Unix HTTP authentication/limits, identity correlation,
concurrent duplicate delivery, replay, monotone expiry/link loss, revoke, terminal
and unsafe slot behavior, SDK `setup_fnc`/`DupFd` consumption, and preserved
worker/adapter regressions. A real independently launched public executor
consumes a real authenticated job with no signing environment, closes an
unlisted inherited FD, executes the real worker/controller against unavailable
synthetic backend admission, confirms bounded cleanup and returns terminal
receipts. It proves neither successful backend claim nor a live registration or
media connection. Successful synthetic lifecycle checks remain separate tests.
No provider/SFU, real owner, signing key, image build, account, deployment or
paid request is part of these checks. Unit/process checks do not certify PID,
UID, mount, admission, launcher FD policy or container isolation.

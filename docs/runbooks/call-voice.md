# Call voice participant

## Corrections after the November 17 live test

The live pod entrypoint is `services/voice_agent/pod_worker.py`. The historical
separate registrar/executor installation and transport receipts below do not
describe that deployed entrypoint. Preserve the existing authorized owner,
provider, quota and rollback configuration when releasing these corrections.

- Barge-in keeps the same provider session, microphone listener and vcd anchor.
  The SDK cancels/truncates the response; the adapter fences old output, reaps
  its writer, requires the correlated native clear receipt and starts a new
  writer. Pause/mute/remove and failed native clear still stop the session.
- First-turn input is no longer silenced for a second three-second SDK AEC
  warmup. Macro requests echo cancellation on human browser microphones and
  vcd excludes bot/self tracks. Acoustic echo quality still needs a real call;
  synthetic interruption tests are not an echo-quality acceptance.
- The adapter reports playback start when its first PCM packet enters the CLI
  pipe. This drives the SDK's speaking state; it does not confirm speaker
  output. Grant renewals preserve the last observed state and control-version
  acknowledgement, including for older workers that sent `connecting`.
- Remove persists its generation fence immediately, then waits at most three
  seconds, bounded by the original remaining lease, for worker release before
  dispatch/participant eviction. Missing release remains `stopping` until the
  lease expires; SFU eviction alone never claims provider cleanup succeeded.
- Worker logs retain fixed SDK/provider failure categories. The scalar
  `boundary=cli-pipe first_pcm_ms` measures SDK speech-stop notification to
  first pipe acceptance, excluding earlier VAD detection delay and later
  SFU/receiver playout. Compare it with end-to-end call measurements; never
  report it as the under-1.5-second speaker target.

Release verification must cover first-turn and later-turn interruption plus an
answered successor, visible speaking/listening transitions, confirmed release
on Remove, fallback when a worker does not release, and a fresh end-to-end
latency distribution. No provider/VAD setting was tuned from an offline mock.
Deployment belongs to K8s-Admin and milestone acceptance to Tooling-Abnahme.

Current installation: [separate registrar/executor roles](../INSTALL.md).
Current media integration: [vccli/vcd contract](../design/call-voice-vcd-contract.md).
The product worker now uses vccli pipes and requires signed source/lease policy
acknowledgement. Previous direct-RTC mixing, output and SFU receipts below are
historical; they do not prove this adapter or authorize real-provider use.


The speaking participant is optional and defaults off. It uses a named LiveKit
Agents worker and the existing call room. See the [decision](../design/call-voice-adr.md)
and [worker guide](../../services/voice_agent/README.md). The
[source proof](../design/call-voice-source-proof.md) separates retained worker
receipts from final integration checks.

For a credential-free, network-disabled check of the actual pinned provider
contract and the hard-Euro budget gates, use the
[offline gateway checklist](call-voice-newapi-offline.md). The commands below
include dependency/image setup and are not the strict no-network procedure.

## Isolated validation

Use the current credential-free, network-isolated commands in the
[offline gateway checklist](call-voice-newapi-offline.md), including
`test_handoff.py`. No registrar, SFU or provider is started by that procedure.
The old `e2e/gate.py` launches the retired combined `worker.py start` entry and
is retained only as historical direct-RTC fixture evidence; do not run it as
validation of the separate roles or the vccli adapter.

The historical harness created unique local Docker resources with a digest-pinned LiveKit
server, the actual worker SDK and Realtime plugin, synthetic RTC microphones and
a loopback WebSocket mock. Credentials are generated in memory. It persists
metadata receipts under `services/voice_agent/e2e/receipts/`; synthetic PCM is not
saved. Use the printed receipt for the exact assertions and measured bounds.
The harness controller is a local mock: this is an RTC/plugin transport test,
not a Rust HTTP plus SFU end-to-end test. A separate canonical Rust response
fixture checks the worker control wire contract. Semantic inference, paid
gateway access and acceptance with two real human participants remain separate
gates. Those historical receipts kept a three-second SDK AEC warmup; they do
not establish the corrected first-turn interruption behavior described above.

The independent integrated replay passed 63 focused tests and 33 transport checks,
including RTC eviction. The [source proof](../design/call-voice-source-proof.md#independent-integrated-replay-and-local-packaging)
links the immutable receipt, measured bounds and local image-build proof. All
eight image inputs and eleven Python source hashes matched those historical proofs. The image
is built locally and remains unpublished; this does not establish production or
real-provider acceptance.

The subsequent offline URL-validation hardening changes `config.py`; the image
and transport manifests above do not attest to that newer source. See the offline
checklist for the current tests; SFU transport/image revalidation remains separate.

## Configuration prerequisites

DSS reads these through `MacroConfig`:

| Value | Meaning |
| --- | --- |
| `CALL_VOICE_AGENT_NAME` | Explicit dispatch name, currently `macro-voice` |
| `CALL_VOICE_WORKER_SECRET` | Dedicated worker credential, at least 32 bytes |
| `CALL_VOICE_GATEWAY_QUOTA_APPROVED` | Operational gateway cost/privacy clearance; defaults false |
| `CALL_VOICE_MAX_SESSIONS` | Shared active-session limit; defaults 2, range 1–16 |
| `CALL_RECORDING_ENABLED` | Explicit recording/legacy-transcription opt-in; defaults false |

The per-user `enable-speaking-call-participant` feature flag and existing
`enable-programmatic-calls` gate must permit new admission. Disabling either
flag, or a failed flag evaluation, blocks Add while retaining status and Remove
for an existing generation. These operations still require a personal session,
current call membership, join eligibility and exact STANDARD human RTC presence.
Flags never replace these authorization checks.

Only the backend registrar receives `LIVEKIT_URL`, `LIVEKIT_API_KEY` and
`LIVEKIT_API_SECRET`. The independently launched executor rejects signing
configuration and receives `VOICE_NEWAPI_BASE_URL`, `VOICE_NEWAPI_KEY`,
`VOICE_NEWAPI_MODEL`, `VOICE_CONTROL_URL`, `VOICE_CONTROL_SECRET` and
`VOICE_GATEWAY_QUOTA_APPROVED=1`, plus its distinct bridge-auth and regular-owner
pipes. Follow [INSTALL](../INSTALL.md) for the public entrypoints, explicit SDK
`setup_fnc`/`DupFd`, one-shot slot routing and required runtime isolation.
The executor's shared control secret must match DSS's
dedicated worker secret. Provider URLs require HTTPS in real mode. Ambient
OpenAI credentials, LiveKit inference, alternative providers and automatic
dispatch are not supported. `VOICE_MAX_SECONDS` defaults to the hard session
limit of 600 seconds and cannot exceed it. The worker accepts only the fixed
`macro-voice` dispatch name; DSS must use that same name. Only the isolated
harness sets `VOICE_LOCAL_TEST_ONLY=1`, restricting inference to loopback; it is
never a product fallback.

Read-only authenticated catalog inspection can identify a candidate model, but
does not prove WebSocket/audio capability or grant API permission. It requires
no key creation or inference. Do not configure real gateway access until a
dedicated authorized service credential, approved funded hard quota and pricing,
data-processing terms and region are approved. Session duration, capacity
and start-rate limits do not guarantee a currency budget. This runbook does not
authorize any deployment or secret-manager change.

## Capture and playback

S3 recording configuration continues to support existing recording playback.
Storage credentials alone no longer enable new capture. With
`CALL_RECORDING_ENABLED=false`, both channel and meeting startup skip Egress and
legacy transcription dispatch. Adding a voice participant never starts either.
An operator who separately enables recording must supply complete existing S3
configuration; the voice worker never exports recordings or transcripts.

Existing production environment and data are unchanged by this source change.
Secret-manager registration and deployment remain explicit operational steps.

## Control and failure behavior

Use the authenticated call UI. Public controls resolve the room from the stored
active call and include the observed session generation. Full-state PATCH also
requires the expected control version. A stale version returns 409; refresh the
state and require a fresh user action rather than replaying the stale command.
Worker admission, heartbeat and release use separate internal endpoints with the dedicated secret.
Do not put that credential in a browser, room metadata or ordinary room packets.

Pause and global output mute close the provider, stop listening/output and reset
ephemeral context. Resume or unmute starts fresh context. Removal first fences
the generation, then cleans up the named dispatch and bot. A stopping state is
not a confirmed stopped state: worker release or the bounded lease determines
when provider work has stopped. The human call room must survive removal.
Terminal provider failure requires confirmed cleanup before the user explicitly starts a fresh generation.

The worker treats mandatory `expiresInSeconds` and the remaining lease as
relative budgets from each request start on its monotonic clock. `expiresAt` is
informational; worker wall-clock offset must not extend a session or lease.
The original generation deadline can only shrink, including across pause/resume.
Control polling continues independently during RTC/provider startup. A late
response cannot retroactively renew an expired lease.

Shutdown fences custom input, disables output and clears playout before waiting
for cancellation. It independently closes public provider sessions and HTTP
resources, the SDK session/model, microphone sources and owned bot output
publications. Awaited cleanup is bounded to 2.4 seconds, conditional on event-loop
progress and synchronous SDK calls returning. Uncertain cleanup does not release
capacity: it retains the lease and terminates only the guarded dedicated job
process. See the [worker proof](../../services/voice_agent/proof/README.md) for
stage budgets and the limits of socket closure as a cost guarantee.

Investigate sanitized status categories and scalar timing/counts. The worker
explicitly disables SDK GenAI content capture, including its permissive default.
Never enable SDK raw-event logs, session reports, history/evaluation exports or console
recording to diagnose the worker. Provider failure and lost control leases stop
the worker; there is no fallback or automatic redispatch.

## RTC credential lifetime

The pinned SFU v1.13.11 uses protocol `46332a036e25`; its
[agent token builder](https://github.com/livekit/protocol/blob/46332a036e25/agent/token.go)
issues a room-scoped, server-held job JWT valid for one hour. Agents 1.8.11
exposes no job-token TTL override. This credential is separate from the
application's ten-minute session deadline and short worker lease. Neither the
application deadline nor self-hosted `RemoveParticipant` revokes that JWT; see
[LiveKit token lifecycle](https://docs.livekit.io/frontends/reference/tokens-grants/).
Generation fencing, worker/provider shutdown and exact bot cleanup remain
necessary. Review the residual credential/rejoin risk before production use;
this MVP does not fork the SFU or patch SDK internals.
In the separate-role source, that SDK job JWT remains in the backend registrar's
SDK boundary and is never serialized to the executor. The executor's vcd room
grant remains separately owner-, generation- and lease-bound. Runtime isolation
and terminal cleanup still require independent operator acceptance.

## Source publication

Review the feature against the exact production-line base. If that commit is
not published, first coordinate a new snapshot ref on the canonical source
repository without moving existing refs. Then publish the feature branch and
open its draft PR against that snapshot. Do not substitute an older default
branch, deploy, or merge as part of this procedure.

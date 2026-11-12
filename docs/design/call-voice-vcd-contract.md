# Macro voice bridge contract (version 1)

Stacked on PR 2, unchanged snapshot base `production/voice-baseline-20261112`.
This is the integration contract, not a transport or provider acceptance receipt.
The named AgentDispatch schedules a worker; it is **not** a vcd room grant.

## Checked upstream boundary

Read-only comparison on 2026-11-12: vcd main
`2a401cd22023ad5900cf6226fa079e4d6ea17a96`, vccli main
`9fcfdece6ef9c289af28360c203091b02831a1ac`, protocol 1.2.
Available: owner-scoped LiveKit session reuse, `join/listen/say/leave`, inherited
pipe `--livekit-token-fd N`, 48 kHz mono s16le, `listen --frames` with binary
stdout and JSON control stderr, or raw mixed PCM from `listen`. No Macro owner verification, source policy,
generation fencing, lease enforcement or grant renewal is implemented there.
vcd currently subscribes to audio without checking microphone source or STANDARD
kind; participant IDs alone cannot prove the permitted source. Detach has a
30-second grace. JWT expiry does not disconnect an already joined participant.

## Separate authorization and binding

`POST /call/record/{call_id}/voice/worker/room-grant` (dedicated worker route, outside browser authentication). Authorization is the existing
dedicated worker Bearer. `X-Vcd-Authorization: Bearer <Zitadel access token>` is
separate proof of the regular vcd owner; neither credential substitutes for the
other. Request is the existing deny-unknown-fields `VoiceWorkerRequest`:
`generation`, `workerId`, `dispatchId`, `controlVersion`, `observedStatus`.
No owner, room, URL, identity or source list is accepted from that body.

DSS verifies the owner token's RS256 signature against configured public JWKS,
issuer, vcd audience, expiry/nbf, exact approved subject and the vcd project's
`vc.user` role. The approved regular-human subject and public verification
configuration must come from the owner handoff; no machine/fixture identity,
account creation or unverified JWT decode is an acceptable handoff. Missing
configuration disables admission. Public JWKS rotation requires configuration
refresh; an unknown signing key fails closed. No owner token is persisted.

A generation uses one persisted random UUIDv4 bot nonce. Its identity is
`vcd-<lowercase sha256(UTF-8 verified Zitadel sub)>-<bot nonce>`, display name
`Voice-Bot`; status, control, JWT, SFU removal and UI use that same identity.
The configured target alias maps to the existing backend SFU; neither a URL nor
a guessed room may come from the worker. Grant minting checks the current
claimed worker, dispatch, exact control version, running/unmuted state, live
lease, generation deadline and a nonempty fresh authorized-human roster.

Response (camelCase): `generation`, `controlVersion`, `botIdentity`, `roomName`,
`address` (`livekit/<configured alias>/<stored room>`), `humanIdentities`,
`leaseSeconds`, `expiresInSeconds`, `expiresAt`, `token`, `policyVersion: 1`.
`token` is a short-lived LiveKit JWT (at most the remaining lease and verified owner-token lifetime, always < 5
minutes), exact room Join/Subscribe/Publish, microphone-only publish, no data,
admin/create/list/record/SIP rights. Signed metadata `macroVoice` carries version,
callId, generation, workerId, controlVersion, humanIdentities and lease expiry.
The response is no-store, excluded from tracing and never logged. The token is
only in memory and inherited pipe FD >=3; never argv/env/files/logs.

## Worker and required CLI/vcd extension

Worker accepts the dispatch without connecting its JobContext room. It obtains
control and room grant, checks `vccli whoami --json` equals the approved owner,
then starts `vccli join ADDRESS --livekit-token-fd 3 --json`. Token travels on
FD 3, with stdin reserved for PCM on `say`. `listen ADDRESS` (raw policy-filtered PCM) and
`say ADDRESS` attach to that owner's single session. No worker RTC subscription,
mixer track or output publication exists in the product path. Local buffers
hold at most five 20-ms frames; output backpressure beyond 100 ms is terminal.
Provider input/output is 24 kHz mono s16le, converted with the pinned SDK's
streaming resampler to/from vcd's 48 kHz frames. No recording or transcript.

Required extension, deliberately **not claimed as shipped**:

- vcd must verify the signed `macroVoice` policy, enforce exact owner/identity,
  room/call/generation/worker binding, STANDARD human microphone tracks only,
  exclude bots/transcriber/own audio, and bound media by the signed lease.
- `joined` must contain `voicePolicy` equal to `{version:1, generation,
  controlVersion, identity, humanIdentities}` from the verified policy; vccli
  must preserve it in join stdout and listen stderr. Absence/mismatch is fatal
  before provider allocation. Do not add an unsupported command flag.
- Renewal uses existing `join.livekit.token` with the same identity/generation
  and a higher/equal control version, atomically validates the fresh lease and
  replaces sources, flushes queued audio, without a second SFU participant.
  vccli must preserve this acknowledgement through its existing pipe path.
- A changed source list or desired version closes provider and all media pipes,
  flushes buffers/context, explicitly leaves, then resumes only after fresh
  authorization and policy acknowledgement. No stale frames cross that fence.
- Pause/mute close provider/input/output and leave immediately. Resume creates
  fresh provider context within the original hard generation deadline. Revoke,
  expiry, last-human departure, EOF, malformed protocol or subprocess failure
  stop everything. Explicit owner-scoped `leave` is mandatory; grace detach is
  not cleanup. SIGTERM, bounded wait, then SIGKILL apply only to owned children.
- Current CLI `leave` is owner/address scoped, not generation scoped. Before
  enabling this adapter, CLI/vcd must fence cleanup to the acknowledged generation
  and identity; an old worker must never leave a successor's session.
- Current CLI has no acknowledged output clear. On interruption this adapter
  stops fail closed rather than claiming native playout was flushed. A bounded,
  generation-fenced output-clear acknowledgement is required for continuing
  barge-in dialogue. This is an additional CLI/vcd handoff gap.
- Renew/leave must not reattach another generation or an older identity. vcd
  must revoke queued media at lease expiry even if the worker is partitioned.

Manager handoff: separate vccli/vcd changes must implement the above policy
acknowledgement, source enforcement, renewal and expiry fence before real use.
The Macro worker fails closed against current merged binaries. Owner handoff,
provider GA compatibility/privacy, a verified hard EUR cap with reserve, and
human duplex/interrupt/pause/mute/revoke/leave plus ICE/latency acceptance remain
separate gates. No deployment, provider call, migration or infrastructure is
part of this change.

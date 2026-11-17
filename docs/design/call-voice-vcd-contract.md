# Macro voice bridge contract (adapter revision 2)

Stacked on PR 2, unchanged snapshot base `production/voice-baseline-20261112`.
This is the integration contract, not a transport or provider acceptance receipt.
The named AgentDispatch schedules the backend registration bridge; its authenticated
[keyless handoff](call-voice-keyless-handoff.md) reaches an independently launched
one-shot executor. It is **not** a vcd room grant. See [installation](../INSTALL.md).

## Reviewed upstream boundary (protocol 1.3)

The adapter targets these reviewed feature stacks, not main or a release:

- vccli `dks/DKS-345-voice-policy`, current source head
  `868bde980bd0b96a7801c7edd2e8fb7a12fa8907`; includes the owner-handoff and renewal contracts.
- vcd `dks/DKS-359-reconnect-lease`, current source head
  `fe262392d663f81ab0266855455aa6dc37422529`; includes unchanged-policy renewal preservation.

The original [vccli PR 5](https://github.com/servas-ai/vccli/pull/5) and
[vcd PR 4](https://github.com/servas-ai/vcd/pull/4)/[PR 5](https://github.com/servas-ai/vcd/pull/5)
remain separate open prerequisite deliveries on their snapshot bases. The newer
fixes were merged only into the feature stacks above; do not merge or retarget
those prerequisites as part of installing this adapter.

The authoritative launcher interface is `docs/MACRO-ADAPTER.md` at the current
vccli source head, complemented by `docs/OWNER_HANDOFF.md`. The historic protocol
pins in that handoff document identify the unchanged 1.3 wire contract;
`proto/PROTOCOL.md` remains byte-identical between these vccli/vcd stacks.
Admission checks capabilities and policy, never a binary version string. Older
binaries fail closed. These pins are offline interface evidence, not live
acceptance, a release or a successful fresh full vcd dependency installation.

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

## Worker admission and media

The dispatch accepts scheduling without connecting its JobContext room. After
fresh authorization/grant and `vccli whoami --json` owner verification, launch:

```text
vccli join ADDRESS --livekit-token-fd FD --json --voice-generation GENERATION --voice-identity IDENTITY
vccli listen ADDRESS --voice-generation GENERATION --voice-identity IDENTITY
vccli say ADDRESS --voice-generation GENERATION --voice-identity IDENTITY
```

FD is an inherited anonymous pipe >=3, closed after its bounded token write.
Stdin remains exclusively PCM for say. The long-lived join process is the
anchor. Before allocating a provider or media streams, compare join's nonempty
SID, req, exact address, caps `macroVoice:1`, `fencedLeave:1`,
`outputClear:"native-source-v1"` and all five `voicePolicy` fields with the fresh
grant/control: version 1, generation, controlVersion, identity, humanIdentities.
Safe unknown policy/capability fields may remain. Listen must acknowledge the
same SID/address/caps/policy on **stderr** before any PCM is read from stdout.
stdout is exclusively raw 48 kHz mono s16le PCM (960 samples/20 ms).

Only vcd owns the SFU connection. It verifies the signed metadata and filters to
STANDARD authorized human microphones, excluding bots/transcriber/own audio.
The worker uses the pinned SDK streaming resampler for 24 kHz mono provider
input/output. Queues hold at most five frames; queue/PCM write waits beyond
100 ms are terminal. No direct competing worker RTC pipeline exists.

## Existing-session renewal and policy transitions

For unchanged generation, identity, controlVersion and humanIdentities:

```text
vccli renew ADDRESS --livekit-token-fd FD --sid SID --voice-generation GENERATION --voice-identity IDENTITY --json
```

The CLI tokenlessly verifies the existing SID/fence/policy before sending the
fresh pipe grant to that same session. Validate the single renewed joined ack,
same SID/address/caps/all policy fields and successful one-shot exit. Preserve
the original anchor, provider, listen/say streams, media epoch and PCM/resampler
state. vcd replaces only the still-live signed lease for this identical policy;
it does not clear native output, invalidate say streams or cancel input readers.
The previous signed lease and independent watchdog remain enforced while renewal
is pending. Renewal never reopens ready or revives a concurrently fenced epoch;
any failure is terminal. No second SFU identity or provider session is admitted.

Protocol 1.3 has no atomic expected-SID join field. Its same-version retired
replay fence prevents a closed generation reopening during renewal. A changed
controlVersion/roster cannot use in-place renew; no unsupported wire field is
sent. The control loop first fences and closes provider/media/context, performs
fenced leave, then freshly authorizes and joins. Pause/mute also close and leave;
resume creates fresh provider/media context inside the original generation
deadline. Revoke/remove/owner or lease expiry/last human/transport loss/EOF,
malformed JSON, process failure, timeout and sustained backpressure fail closed.
A terminal transport loss never reattaches a successor or retries unscoped.

Output turn completion uses the pinned SDK's synchronous `AudioOutput.flush`
to seal the current segment and schedule one bounded asynchronous drain. The
drain waits for an already accepted capture, flushes the native 24→48 kHz
resampler, sends all remaining authorized samples in exact 20 ms packets and
zero-pads only the last partial packet. Payload samples and padding have
separate counters; playback position excludes padding. `total_payload_samples`
and `total_padding_samples` count synchronous `stdin.write` acceptance, even when
clear/failure interrupts the subsequent drain. `total_drained_samples` and
`total_drained_padding_samples` count completed drains. Reset separates nominal
samples never submitted (`total_discarded_samples`) from submitted samples whose
drain was interrupted (`total_unconfirmed_samples` and its padding counterpart).
Submitted bytes may already have reached the child; they cannot be labeled lost
or recalled by a clear. Repeated or empty flush
calls do not duplicate output. A successor capture waits for the sealed segment;
it cannot overtake its tail or build an unbounded segment/task queue.

The adapter reports `playback_finished` only after that segment's final CLI pipe
write/drain completes. This is a pipe boundary, not an acknowledgment of native
SFU, Opus receiver or human playout. Interrupt, clear, expiry, failure and
cancellation discard/fence the old segment and report interrupted completion;
no old tail may enter a replacement media epoch. The existing 100 ms per-write
backpressure remains terminal, and the overall flush drain has a separate
500 ms bound.
Concurrent capture calls fail closed rather than accumulating provider deltas.
Unchanged-policy renewal preserves the in-flight drain without reopening a fence.

Before this repair, 49,200 input samples lost 64 pending bytes and 2,816 native
flush bytes (2,880 bytes total); 144,000 samples lost 944+976=1,920 bytes. The
loss was length dependent, and even a short answer could disappear completely.
The repaired 49,200-sample case has 196,800 payload bytes plus 960 padding bytes;
the 144,000-sample case has 576,000 payload bytes with no padding. These are
synthetic sample/pipe assertions, not provider or human acceptance.

## Interrupt and cleanup receipts

On interrupt, synchronously fence the old writer and discard PCM/resampler
buffers. Close provider transport and SDK context, then:

```text
vccli output-clear ADDRESS --sid SID --voice-generation GENERATION --voice-identity IDENTITY --json
```

The CLI correlates the wire request before emitting its receipt. The adapter
requires a nonempty req, exact saved SID and voiceFence, `op:"output-cleared"`,
`scope:"native-source"` and `maxWaitMs:100`, plus successful exit. Only then start
a fresh say stream and provider context. The anchor remains attached. Native
source clear cannot recall RTP/SFU/receiver jitter audio and proves **no receiver
silence**. Missing/mismatched receipts, EOF or timeout are fatal.

Every teardown explicitly runs:

```text
vccli leave ADDRESS --voice-generation GENERATION --voice-identity IDENTITY --json
```

Fence media and stop/reap listen/say first, but keep the original join control
anchor attached until this leave completes. The final Macro client detach
closes the vcd session immediately, so killing the anchor first loses the
correlated receipt. Keep the anchor even after an unaccepted join
acknowledgement; do not reopen the terminal media fence to run cleanup.
After the leave attempt, reap all owned processes even when its receipt fails.
Track process creation until its handle is registered before taking the cleanup
snapshot. A cancelled close waits for its single bounded teardown to finish
reaping before propagating cancellation; repeated close calls share that result.

Require successful exit and the single correlated `leave-ok` receipt with exact
original SID and voiceFence. If the original join ack was lost, the fresh-grant
fence is retained and the receipt must provide a nonempty SID. Closed/not_found,
EOF, detach or exit 0 without the receipt are never cleanup confirmation. No
unscoped fallback and no successor lookup is permitted. Cancellation runs owned
process cleanup; SIGTERM and bounded wait precede SIGKILL of owned children
only. Uncertain cleanup retains the lease and exits only the dedicated worker
job process; the human call is preserved. Adapter control receipts are bounded
at 500 ms, join/renew at 3 s, owned process reaping at 200 ms per escalation.

## Verification and remaining gates

Worker/adapter tests use exact protocol-shaped CLI JSON, inherited anonymous
FDs, raw-PCM subprocess pipes and synthetic providers. Backend domain mocks,
owner signature and PostgreSQL CAS tests are distinct checks: record which
actually ran; do not treat static inspection or a partial Rust build as a pass.
No browser behavior changes in this adapter; the existing UI screenshot remains
applicable. Offline fixtures do not prove live native/SFU playout, receiver
silence, owner handoff, provider compatibility, real participant count or human
acceptance.

The per-job regular-owner FD handoff, provider GA/model compatibility,
privacy/region/retention approval, hard total EUR cap <=10 with reserve and no
auto top-up, explicit human test go and two-human German/overlap/interrupt/
pause/mute/revoke/leave plus UDP/ICE-TCP and question-end to response-audio
p95 <=2 s acceptance remain separate gates. No deployment, provider call,
account, migration, image/publish or infrastructure is part of this change.

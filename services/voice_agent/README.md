# Voice worker through vccli/vcd

The named LiveKit AgentDispatch schedules one fenced worker. It is not a room
grant. The worker never calls `JobContext.connect`, subscribes to room tracks,
or publishes an RTC output. Call media goes through one owner-scoped vcd
participant, using `vccli join`, raw `listen` PCM and `say` stdin.

The exact backend, CLI/vcd and owner contract is
[call-voice-vcd-contract.md](../../docs/design/call-voice-vcd-contract.md).
**Current merged vccli/vcd do not implement the signed source/lease policy.**
The worker requires a matching `joined.voicePolicy` before opening any provider
resource, so current binaries stop fail closed. No live call is accepted by
these offline checks. The previous direct-RTC SFU receipts are historical.

## Configuration and authorization

Existing explicit `VOICE_NEWAPI_BASE_URL`, `VOICE_NEWAPI_KEY`,
`VOICE_NEWAPI_MODEL`, `VOICE_CONTROL_URL`, `VOICE_CONTROL_SECRET` and
`VOICE_MAX_SECONDS` remain required. Ambient provider defaults are not used.
Remote control transport requires HTTPS; HTTP is allowed only on loopback.
Real configuration still requires the quota approval flag; it does not establish
an enforced monetary hard cap. No provider invocation is part of this change.

`VOICE_VCCLI_BIN` defaults to `vccli`. Use a trusted installed binary and the
regular approved user's existing Zitadel CLI login. The worker never invokes
login, creates an account, forwards `VCCLI_TOKEN` fixture authentication or sends
its provider/control credentials to the CLI. CLI auto-update is disabled for
owned media processes. The existing CLI runtime/config directories must be
available to the per-job launcher; the agent's temporary home is not a login.

`VOICE_VCD_OWNER_TOKEN_FD` is only a pipe descriptor number >=3. The per-job
launcher must inherit a pipe containing the same approved regular owner's
Zitadel access token, followed by EOF. The worker verifies pipe type and bounds
input to 16 KiB / 3 seconds, retains the token only in memory, and sends it only
as the separate `X-Vcd-Authorization` proof to the authorized backend grant
route. Worker Bearer, Macro credentials, owner access token and room JWT remain
separate. No owner-ID request field, owner-token export command or automatic
login is invented. Launcher FD inheritance and the regular-owner handoff are
still integration gates; the AgentServer subprocess does not by itself prove
that such a descriptor is delivered to each job.

DSS `CALL_VOICE_VCD_BINDING` is optional public JSON configuration, absent by
default: `issuer`, `audience`, `projectId`, `ownerSub`, `target`, `jwks`. It pins
public RS256 keys, vcd issuer/audience/project and the approved regular owner.
The target alias must map to DSS's existing SFU in vcd configuration. Missing
binding disables new voice admission. Wrong owner/signature/issuer/audience,
expired/not-yet-valid tokens or missing `vc.user` are rejected. Unknown rotated
keys require a public configuration refresh. No real binding is provisioned
here; the regular-owner handoff must establish its values and human provenance.

## Media and lifecycle

vcd PCM is 48 kHz mono s16le / 960 samples / 20 ms. The pinned SDK streaming
resampler converts to 24 kHz mono provider input and back to 48 kHz output.
There is no direct room mixer or RTC publication in the worker. vcd must
explicitly acknowledge filtering to the backend's STANDARD human microphones;
raw mixed PCM is not trusted without that policy. Input queues contain at most
five frames, dropping oldest on overload. Output uses bounded pipe buffering
and a 100 ms drain timeout; sustained backpressure ends the session.

Independent 250 ms control polling, monotonic generation/lease watchdogs and
CAS remain. Grants renew through inherited-token-pipe joins once per second;
the required vcd atomic same-identity policy renewal is an outstanding protocol
extension. Source/version changes fence and close the old provider and pipes
before applying a fresh grant. Pause/mute close media/provider and discard
context; resume starts fresh without extending the generation deadline.

Remove/revoke/expiry/EOF/process failure cancel owned tasks, SIGTERM then SIGKILL
only owned CLI processes, and explicitly leave the owner session. Unconfirmed
cleanup does not release the worker lease and forces only the dedicated owned
job subprocess to exit. Backend removal targets the exact vcd identity and keeps
the human call. Generation-scoped CLI leave and acknowledged output clear are
still missing upstream: current interruption stops fail closed, not a claim of
continuing barge-in support. See the contract for these concrete handoff gaps.

Privacy controls remain: no console/record mode, no audio/transcripts/provider
raw events persisted, content capture and provider tracing disabled, redacted
SDK diagnostics. Tokens never enter argv/env/files/logs; the room token enters
vccli only via `--livekit-token-fd` with stdin reserved for PCM.

## Offline checks

Use the existing frozen Python environment and pytest suite, including
`test_vccli_media.py`. Tests use in-memory provider transports, a local synthetic
CLI child, and native resampling; they perform no provider/SFU call.
`test_provider_contract.py` still locks the pinned GA 24 kHz/session wire format.
The UI trust test binds the STANDARD vcd identity to the authoritative generation.
Rust owner-verification tests use the existing repository's synthetic signing
fixture and public JWKS. Tests are separate from real owner login, cross-repo
protocol, provider/privacy/hard-cap and human acceptance.

# Voice worker through vccli/vcd

The named LiveKit AgentDispatch schedules a signing backend bridge. It hands
one identity to an independently launched, keyless one-shot executor over an
authenticated Unix socket. See the [installation contract](../../docs/INSTALL.md)
and [handoff protocol](../../docs/design/call-voice-keyless-handoff.md). A dispatch
is not a room grant. The worker never calls `JobContext.connect`, subscribes to room tracks,
or publishes an RTC output. Call media goes through one owner-scoped vcd
participant, using `vccli join`, raw `listen` PCM and `say` stdin.

The exact backend, CLI/vcd and owner contract is
[call-voice-vcd-contract.md](../../docs/design/call-voice-vcd-contract.md).
The adapter targets vccli `dks/DKS-345-voice-policy` and vcd
`dks/DKS-359-reconnect-lease` (protocol 1.3), including their merged fixes.
Exact reviewed source heads are pinned in that contract. The older prerequisite
PRs remain separately open on their snapshot bases; these stacks are neither
main nor a release. The worker checks SID/address, capabilities and all
five `joined.voicePolicy` fields before opening any provider resource; stale or
incompatible binaries stop fail closed. No live call is accepted by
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

The independent executor receives its fresh owner pipe directly from the
regular `vccli owner-handoff` session provider via pinned local socket/peer,
not an environment-only FD and not the SDK. It requires the immutable public
`--owner-binding`, exact sender PID/UID and one anonymous read pipe, 16 KiB,
3 seconds and EOF. Every child CLI uses the same binding and explicit OIDC
configuration. See [the complete owner contract](../../docs/design/call-voice-owner-session.md).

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
five exact 20-ms frames, including after resampling; a full queue wait beyond
100 ms is terminal. Output uses bounded pipe buffering and a 100 ms drain
timeout; sustained backpressure ends the session.

Provider output deltas may contain more than 100 ms of valid 24 kHz mono PCM.
The adapter processes them in at most 100 ms resampler inputs, draining exact
20 ms vccli packets between slices. A large transport chunk is not an invalid
audio format. Fencing or an epoch change stops the remaining slices immediately;
the existing pipe buffering and drain timeout still apply.

At turn end, synchronous SDK `flush()` seals the segment and starts one bounded
asynchronous drain (500 ms total): native resampler tail, remaining payload,
then zero padding
only to complete the final 20 ms packet. Payload/padding counters are separate;
actual pipe acceptance, completed drains, never-submitted nominal samples and
accepted-but-unconfirmed samples remain distinct if Clear/Fail interrupts a drain;
playback position excludes padding. `wait_for_playout()` waits for CLI pipe drain
completion, which does not prove SFU/receiver playout. Repeat/empty flush is
idempotent. A new capture cannot overtake the previous tail; concurrent captures
fail closed to prevent an unbounded frame queue. Clear/fence and
cancelled output end that segment as interrupted and cannot leak its tail into
a successor. The existing 100 ms per-write backpressure remains in force.

Independent 250 ms control polling, monotonic generation/lease watchdogs and
CAS remain. Grants renew through `vccli renew` with inherited token pipe, SID
and fence once per second, only for unchanged controlVersion and humanIdentities. The
anchor, provider, listener/say processes, media epoch and resamplers remain
continuous. vcd updates only the live signed lease for the identical policy,
preserving native pending audio and input readers. Room-grant renewals carry no
observed status; heartbeat observations remain authoritative for speaking/listening.
A failed renewal fences all
media; a renewal never reopens a concurrently fenced epoch.
The CLI tokenlessly checks the existing session and relies on the same-version
retired replay fence, never a higher-policy in-place renew. Source/version
changes fence and close the old provider and pipes
before applying a fresh grant. Pause/mute close media/provider and discard
context; resume starts fresh without extending the generation deadline.

Remove/revoke/expiry/EOF/process failure fence media and cancel owned tasks.
Listen/say processes stop first; the join control anchor stays attached until
the fenced leave receipt, including after an unaccepted join acknowledgement.
Media stays fenced throughout cleanup. In-flight process creation is tracked;
cancelled close calls finish the shared teardown before propagating cancellation.
Finally SIGTERM then SIGKILL reap only owned CLI processes. Unconfirmed
cleanup does not release the worker lease and forces only the dedicated owned
executor to exit. The one-shot slot remains permanently unavailable. Backend removal targets the exact vcd identity and keeps
the human call. Leave requires the exact correlated `leave-ok` SID/fence
receipt; closed,
not_found, EOF or detach do not confirm cleanup. Interrupt retires only the bot output epoch and writer, then requires
`output-cleared` with saved SID/fence, native-source scope and 100 ms maxWaitMs
before a new say writer. The SDK cancels/truncates the current response while
the existing provider session and authorized microphone listener stay continuous.
SDK cancellation of a capture with a pending pipe drain retires the output epoch
through that same bounded native-clear path before the SDK's later clear callback;
actual backpressure deadlines or unconfirmed clear receipts still fence the session.
The interrupting question remains available to that same provider. The worker
explicitly sets the supported SDK option `aec_warmup_duration=0`: browser capture
already requests echo cancellation and vcd excludes its own/bot tracks. There is
no worker-local acoustic echo canceller to warm up; discarding the first three
seconds would lose the interrupting question. The first-turn regression verifies
non-silent microphone forwarding and interruption within the first second.
Real speakerphone echo quality remains a live acceptance boundary. This native clear does not prove receiver silence. Terminal transport
loss never reattaches a successor. See the contract for the precise boundary.

Privacy controls remain: no console/record mode, no audio/transcripts/provider
raw events persisted, content capture and provider tracing disabled, redacted
SDK diagnostics. Tokens never enter argv/env/files/logs; the room token enters
vccli only via `--livekit-token-fd` with stdin reserved for PCM.

## Offline checks

From a fresh checkout, install `uv` and use Python 3.13. Prepare the isolated
service environment from the repository root:

```sh
uv sync --project services/voice_agent --frozen --group dev
```

This preparation may download Python and the locked dependencies; it does not
start the worker or contact a provider. Do not source a service environment or
provide credentials. For an already cached, strictly network-disabled setup,
follow the [offline gateway checklist](../../docs/runbooks/call-voice-newapi-offline.md).
The checks require Linux user/network namespace support. Hosts with disabled
unprivileged user namespaces can use the checklist's existing-operator launcher;
it retains network isolation and runs tests as the invoking user. If neither
documented launcher is available, stop and report the missing prerequisite.

First [build the mandatory companion Go test helper](../../docs/runbooks/call-voice-newapi-offline.md#prepare-the-mandatory-cross-language-owner-helper)
and retain its absolute path in `voice_owner_sender_test_bin`.
Run the complete worker suite, including the CLI adapter, without inherited
credentials or external network access; a skipped cross-language test is incomplete acceptance:

```sh
env -i PATH=/usr/bin:/bin \
  VOICE_OWNER_SENDER_TEST_BIN="${voice_owner_sender_test_bin:?prepare the companion helper first}" \
  unshare --user --map-current-user --net \
  services/voice_agent/.venv/bin/python -m pytest \
  services/voice_agent/test_voice.py services/voice_agent/test_audio.py \
  services/voice_agent/test_lifecycle.py services/voice_agent/test_owned_exit.py \
  services/voice_agent/test_contract.py services/voice_agent/test_config.py \
  services/voice_agent/test_provider_contract.py services/voice_agent/test_turntail.py services/voice_agent/test_vccli_media.py \
  services/voice_agent/test_handoff.py services/voice_agent/test_owner_session.py -q
```

Tests use in-memory provider transports, a local synthetic
CLI child, and native resampling; they perform no provider/SFU call.
`test_provider_contract.py` still locks the pinned GA 24 kHz/session wire format.
The UI trust test binds the STANDARD vcd identity to the authoritative generation.
Rust owner-verification tests use the existing repository's synthetic signing
fixture and public JWKS. Tests are separate from real owner login, cross-repo
protocol, provider/privacy/hard-cap and human acceptance.

For the existing backend voice domain, RS256 owner-verification and PostgreSQL
CAS/lease tests, use Rust 1.94 with a fully prepared, disposable local MacroDB
and `SQLX_OFFLINE` unset:

```sh
cargo test -p call --no-default-features --features voice_backend voice --lib
```

The `voice_backend` feature selects the actual owner and lifecycle adapters
without pulling the unrelated summarizer, recording, RTC or broad HTTP adapters.
The default `outbound` feature includes it; no substitute test implementation is
used. This focused check is not the full default-feature Call suite. Local vcd
operation spans carry the worker trace and generation, never grants or content;
the CLI wire protocol has no trace-context field. Live tracing remains separate.

## Kubernetes pod mode (live Macro, DKS-210)

The owner explicitly replaced the separate registrar/executor/owner-binding
runtime for the live Macro rollout (2026-11-17). `pod_worker.py start` runs one
AgentServer (`macro-voice`, at most `VOICE_POD_MAX_JOBS` = 1–2 concurrent jobs)
and executes the unchanged `worker.entrypoint` per dispatch in a fresh job
process. Per job it mints a regular vcd owner access token with the approved
owner's Zitadel machine key (`VOICE_OWNER_KEY_FILE`, `VOICE_OWNER_PROJECT_ID`,
optional `VOICE_OWNER_ISSUER`, see below; JWT-profile grant with project audience and role
scopes) and hands it to `control.py` over an anonymous pipe (legacy
`owner_binding=None` path). At startup it runs `vccli login --key` with the same
key and requires `vccli whoami` to show `vc.user`. LiveKit signing variables are
removed from the server environment and scrubbed again in every job process (the
SDK exports them to job processes) before `worker.py` is imported.
### Issuer contract (pod mode)

One value names the trusted issuer on both sides: the worker's
`VOICE_OWNER_ISSUER` (issuance: token endpoint host, assertion audience, expected
`iss`) and `issuer` in DSS `CALL_VOICE_VCD_BINDING` (acceptance: signature, `iss`,
audience, owner, `vc.user`). The two must be equal.

- **Without override** the worker uses `https://auth.servas.ai`. Upstream Macro has
  no voice worker and so no default of its own; this fork default keeps existing
  deployments unchanged. Run without override only against that Zitadel instance
  with a DSS binding whose `issuer` is exactly that value.
- **Override:** set `VOICE_OWNER_ISSUER` to a bare `https://host[:port]` origin
  (no userinfo, path, query or fragment; one trailing `/` is stripped; a set but
  empty value fails startup). The worker rejects, at mint time, any token whose
  `iss` is not that value; DSS still verifies it independently. The override
  never relaxes either check.
- **Upgrade, existing owner identity:** the owner key, `VOICE_OWNER_PROJECT_ID`,
  `ownerSub` and project role are unchanged. Only an issuer change needs action:
  roll the new DSS binding (new `issuer` and the new instance's public `jwks`)
  and the worker `VOICE_OWNER_ISSUER` together, with a machine key issued by the
  new instance.
- **Upgrade, valid sessions:** tokens are minted per job and never refreshed. The
  pod mints with its own configuration, not with DSS's: a pod started before the
  switch keeps minting at the old issuer as long as that endpoint and key still
  work. DSS rejects such a token only when it verifies it at the room grant, and
  also on a renewal (same check), fail closed. The pod does not fail at mint
  time. An in flight job is not kept until its grant expires: the worker renews
  the room grant about every second (`renew_media`), and the first renewal DSS
  refuses ends the task, so the session is closed and released within about a
  second of the DSS switch (`test_issuer_switch_session.py::test_active_session_closes_before_grant_expiry_if_renewal_is_denied`).
  Plan the switch as a short interruption of running calls. Roll the worker
  `VOICE_OWNER_ISSUER` and the DSS binding together and restart or drain pods at
  the switch; until then new jobs of old pods are refused by DSS.
- The legacy registrar/executor path (`owner_session.py`) stays pinned to the
  default issuer and ignores `VOICE_OWNER_ISSUER`.

Unchanged: DSS worker secret and owner verification, vcd policy checks,
`validate_grant`, privacy logging. `pod_worker.py check-owner` / `check-vccli`
print only subject, expiry and roles. Deployment manifest: `servas-ai/macro-deploy`
`k8s/voice.yaml`.


### Focused interruption and status regressions

After frozen installation, run `test_barge_in.py`, `test_control.py`,
`test_vccli_media.py` and `test_turntail.py` through the credential-free
network-disabled launcher above. The Barge-in check uses the actual pinned
AgentSession and an in-memory Realtime WebSocket: an active response is cancelled
and truncated, one native output clear retires the old writer, and the successor
response reaches new CLI PCM while the original provider and human listener stay
open. No provider/SFU invocation or audio/transcript persistence is involved.
Native receiver silence and real human/provider turn-taking remain live checks.

Worker timing diagnostics report only scalar monotonic SDK user-state speech-end
(provider speech-stop event arrival) to first accepted CLI PCM milliseconds (`boundary=cli-pipe`). This covers the remaining provider
response path after that event, excluding earlier VAD detection time, and excludes vcd/SFU/receiver playout and is not an end-to-end
latency measurement. The current semantic-VAD medium eagerness remains unchanged;
its end-of-speech detection time should be compared separately before tuning.
SDK errors retain fixed source/cause categories; raw messages, extras, exception
text and stack payloads remain redacted.

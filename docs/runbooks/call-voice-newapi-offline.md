# Voice gateway readiness without provider access

Registration/execution now use the [keyless one-shot handoff](../design/call-voice-keyless-handoff.md)
and [separate-role installation contract](../INSTALL.md). Offline checks do not
prove launcher credential/process/mount isolation or live registration.

Current media integration: [vccli/vcd contract](../design/call-voice-vcd-contract.md).
The product worker now uses vccli pipes and requires signed source/lease policy
acknowledgement. Previous direct-RTC mixing, output and SFU receipts below are
historical; they do not prove this adapter or authorize real-provider use.


This procedure validates this checkout with synthetic configuration and local
mocks. It does not open a provider connection, read credentials, change an
account, provision secrets or authorize deployment. Run it in the voice feature
worktree, not an older default branch. See [call voice](call-voice.md) for lifecycle
and [source proof](../design/call-voice-source-proof.md) for historical transport
receipts.

## Actual pinned provider contract

`services/voice_agent/worker.py` supplies explicit base URL, key and model to
LiveKit Agents/OpenAI plugin 1.8.11. The protocol implementation is in installed
`livekit/agents/llm/_realtime/openai.py`; the plugin delegates to it.

| Concern | Implemented contract / remaining gate |
| --- | --- |
| Endpoint | `VOICE_NEWAPI_BASE_URL=https://gateway.example.invalid/v1` becomes `wss://gateway.example.invalid/v1/realtime?model=…`. The model query is encoded by the SDK. A root base becomes `/realtime`, **without** `/v1`. A complete `/v1/realtime` path is preserved. Custom prefixes are preserved, so supply the complete route when using a reverse-proxy prefix. No endpoint discovery occurs. |
| TLS | Real mode requires HTTPS configuration; the SDK converts it to WSS. aiohttp verifies certificates using its default trust configuration. No insecure TLS toggle or application custom-CA setting exists. Certificate chain, hostname, proxy Upgrade forwarding and idle timeouts remain deployment gates. |
| Authentication | Server-side `Authorization: Bearer <dedicated service key>` on the WebSocket handshake. The SDK sends no `OpenAI-Beta` header. No browser key, ephemeral-session REST request or ambient OpenAI credential is used. `trust_env=False` avoids ambient HTTP proxy/netrc auth. |
| Model | `VOICE_NEWAPI_MODEL` is mandatory and forwarded explicitly. No default or fallback. A catalog row, alias or chat completion success does not establish duplex Realtime capability. The deployment's exact alias/channel mapping remains unverified. |
| Session dialect | Outgoing GA `session.update` uses `type=realtime`, `output_modalities` and nested `audio.input` / `audio.output`. Require the gateway to accept it and acknowledge applied settings in `session.updated`. |
| VAD | SDK default `semantic_vad`, medium eagerness, `create_response=true`, `interrupt_response=true`; `AgentSession` uses `realtime_llm`. No environment knobs for VAD or thresholds. Support and semantic turn quality remain gates. |
| Audio | Base64 PCM16, 24 kHz mono input/output; authorized microphone audio is mixed/resampled by the worker/SDK. Default output voice is `marin`. No environment knobs for voice or format. Input transcription and provider tracing are explicitly disabled. |
| Events | Input `input_audio_buffer.append`; output `response.output_audio.delta`, response lifecycle and speech-start/stop events. The direct provider expects GA event names. Legacy alias normalization exists only in the SDK's Azure mode, which this worker does not enable. |
| Interruptions | SDK sends `response.cancel` and `conversation.item.truncate` and clears local playout. The retained SFU/mock proof covers a matching active response after the initial AEC warmup; first-turn interruption and real-gateway cancellation/charging remain unverified. |
| Lifetime | Explicit admission before opening a provider; bounded DB-relative generation deadline and lease watchdog. Pause/mute close provider resources and discard context; resume opens a fresh session without extending the generation deadline. Connection retries are zero and scheduled SDK session recycling is disabled. No automatic redispatch/fallback. |
| Limits | `VOICE_MAX_SECONDS` is bounded by 600; backend capacity/start-rate limits apply. SDK response `max_output_tokens` defaults to `inf`. There is no local currency limiter, monetary reservation or billing verification. Approval flags are assertions. |

The public [NewAPI Realtime guide](https://doc.newapi.pro/en/api/openai-realtime/)
describes `/v1/realtime`, Bearer auth and a beta header with flat session fields.
The pinned client sends GA fields, as described by the
[OpenAI WebSocket guide](https://developers.openai.com/api/docs/guides/voice-websockets)
and [VAD guide](https://developers.openai.com/api/docs/guides/realtime-vad).
These public references do not prove the deployed gateway's dialect. Do not add
a beta header, change model defaults or replace semantic VAD by guesswork. Obtain
version-specific compatibility evidence first; the offline tests lock down what
this client actually sends.

## Prepare the mandatory cross-language owner helper

Complete owner-handoff acceptance requires the **reviewed companion vccli source**,
not just the released CLI. From the Macro repository root, set the absolute
companion checkout path and build its test-only helper from cached Go dependencies:

```sh
voice_vccli_source=/absolute/path/to/reviewed-vccli
voice_owner_sender_test_bin="$voice_vccli_source/owner-sender.test"
GOTOOLCHAIN=local GOPROXY=off GOSUMDB=off go -C "$voice_vccli_source" test -c \
  -o "$voice_owner_sender_test_bin" ./internal/owner
test -x "$voice_owner_sender_test_bin"
```

Use the network-disabled launcher below for that build as well if installation
must be technically isolated; no download, real auth store or provider is needed.
The absolute binary path is **public test configuration**, never a credential.
Keep `voice_owner_sender_test_bin` as a shell variable and pass it explicitly as
`VOICE_OWNER_SENDER_TEST_BIN` **inside each `env -i` invocation** below. An external
export alone is removed by `env -i` and does not connect the helper.

The owner suite must report no skips; `test_real_go_sender_python_consumer_and_bound_executor`
must pass. A missing helper normally makes that test skip for standalone unit
use: such a skip is **incomplete cross-language acceptance**, not a PASS. If the
helper cannot be built, stop and report the missing offline prerequisite.
All socket paths, including test temporary paths, must fit the 100-byte receiver
limit. Use a short owned test path; if a durable working directory is longer,
its own temporary directory may be mapped to a short alias only in a private
mount namespace. Never remount a host path or relax a security boundary.

## Network-disabled dry-run

Prerequisites: Linux user/network namespaces, cached Python 3.13 and the frozen
uv dependencies. For a fresh environment, first use the credential-free
[dependency preparation](../../services/voice_agent/README.md#offline-checks),
then return here. Missing prerequisites must stop this procedure; do not download
packages, pull images or relax the network boundary during the isolated run. No secret
file or service environment is sourced. `env -i` removes inherited credentials
and telemetry configuration from child processes.

From the repository root:

```sh
git status --short
env -i PATH="$PATH" unshare --user --map-current-user --net \
  uv sync --offline --no-python-downloads --project services/voice_agent --frozen --group dev
env -i PATH=/usr/bin:/bin \
  VOICE_OWNER_SENDER_TEST_BIN="${voice_owner_sender_test_bin:?prepare the companion helper first}" \
  unshare --user --map-current-user --net \
  services/voice_agent/.venv/bin/python -m pytest \
  services/voice_agent/test_voice.py services/voice_agent/test_audio.py \
  services/voice_agent/test_lifecycle.py services/voice_agent/test_owned_exit.py \
  services/voice_agent/test_contract.py services/voice_agent/test_config.py \
  services/voice_agent/test_provider_contract.py services/voice_agent/test_turntail.py services/voice_agent/test_vccli_media.py \
  services/voice_agent/test_handoff.py services/voice_agent/test_owner_session.py -q
git diff --check
git diff --stat
git status --short
```

### Hosts with an existing operator namespace launcher

If unprivileged user namespaces are disabled, an operator who already has
permission to create a local network namespace can use the following variant.
It creates only a process-scoped namespace, drops to the invoking user's UID/GID
before running any project code, clears supplementary groups and inherited
environment, and does not change host configuration or grant new permissions.
Without that existing permission, stop and report the missing prerequisite.

```sh
voice_test_uid=$(id -u)
voice_test_gid=$(id -g)
sudo -n unshare --net -- setpriv --reuid="$voice_test_uid" --regid="$voice_test_gid" \
  --clear-groups env -i PATH=/usr/bin:/bin \
  services/voice_agent/.venv/bin/python -c \
  'import socket; assert socket.if_nameindex() == [(1, "lo")]'
sudo -n unshare --net -- setpriv --reuid="$voice_test_uid" --regid="$voice_test_gid" \
  --clear-groups env -i PATH=/usr/bin:/bin \
  VOICE_OWNER_SENDER_TEST_BIN="${voice_owner_sender_test_bin:?prepare the companion helper first}" \
  services/voice_agent/.venv/bin/python -m pytest \
  services/voice_agent/test_voice.py services/voice_agent/test_audio.py \
  services/voice_agent/test_lifecycle.py services/voice_agent/test_owned_exit.py \
  services/voice_agent/test_contract.py services/voice_agent/test_config.py \
  services/voice_agent/test_provider_contract.py services/voice_agent/test_turntail.py services/voice_agent/test_vccli_media.py \
  services/voice_agent/test_handoff.py services/voice_agent/test_owner_session.py -q
```

The isolated namespace has no external network interface. These tests use
in-process transports and synthetic values; they do not need loopback routing,
SFU credentials or a real gateway key. Provider contract tests inspect the actual
pinned client's outgoing transport request/session event. Passing does not prove
TLS, real WebSocket availability, model entitlement, VAD quality or billing.

Do not run `backend_registrar.py ... start`, `executor.py` against live services,
`worker.py start`, console mode, `/v1/models`, curl, a catalog check or
the Docker SFU harness as part of this dry-run. Existing SFU/mock receipts remain
historical; the Docker harness can pull images and uses a separate daemon/network
boundary. This procedure does not rebuild the image or renew those receipts.

## Operator checklist for a later authorized configuration

Keep real access disabled until each gate has evidence. This checklist requires
no account or secret changes during the offline run.

- Record the approved gateway HTTPS base route, exact Realtime model alias,
  gateway version/channel and GA session/audio/VAD/voice compatibility evidence.
  Confirm the effective WSS path, TLS verification and Upgrade/idle-timeout
  requirements. No claim about the deployed gateway configuration is made here.
- Plan a dedicated least-privilege service key restricted to the approved model
  and workload. Store/inject it through the approved secret manager or a protected
  service environment file **outside every Git worktree**. The existing worker
  consumes `VOICE_NEWAPI_KEY` from its process environment; it does not read key
  files itself. Use the service manager's environment-file/secret injection,
  with restrictive ownership/permissions, rather than adding a new config path.
- Provision `VOICE_CONTROL_SECRET` to match DSS `CALL_VOICE_WORKER_SECRET`
  through the executor-only protected process. Provision approved LiveKit
  registration credentials only to the independent backend registrar, and
  slot-specific handoff authentication only through anonymous pipe FDs as
  specified in the installation contract.
  Do not repurpose a personal/admin gateway key. Never put secrets in shell
  arguments/history, source examples, Git, browser metadata or dry-run fixtures.
- Disable shell tracing, environment dumps and raw SDK/header/event logging.
  Do not print key contents, prefixes, passwords or secret-file hashes. Verify
  only presence, access permissions and categorized validation outcomes. Keep
  content capture, provider tracing and recordings disabled.
- Configure only existing variables from the [worker guide](../../services/voice_agent/README.md#configuration-and-authorization).
  Keep `VOICE_LOCAL_TEST_ONLY` unset in service mode. Leave both worker/backend
  quota approval flags false until financial, privacy/region and compatibility
  gates have signed-off evidence. They are not connected to the gateway ledger.
- A later real-provider acceptance must be separately authorized and funded:
  handshake/settings acknowledgement, duplex audio, interruption/truncation,
  pause/resume, failure/expiry cleanup, first-turn behavior and billing settlement.
  Retain sanitized scalar outcomes only. No such call is part of this procedure.

## USD quota versus a hard Euro ceiling

A quoted **10 USD token quota is not a verified hard EUR limit**. Establish
whether it means a spend-denominated token credential allowance, inference-token
count, prepaid account credit, display estimate or alert. No exchange rate or
conversion is assumed here. The application contains no EUR budget parameter.

Before claiming any chosen Euro ceiling, obtain all of:

- Exact enforced unit/currency and authoritative quota-to-money conversion,
  including text/audio input/output, cached tokens, model/channel/group
  multipliers, FX policy and any taxes/fees within the approved ceiling.
- Dedicated finite credential and funding boundary: unlimited mode, automatic
  recharge, inherited/shared balances and alternative credential exposure ruled
  out. An alert or UI display preference is not enforcement.
- Proof of atomic admission/reservation across concurrent streams and all workers,
  including already-open sessions. Determine settlement timing and the maximum
  in-flight overshoot; exhaust-before-connect rejection alone is insufficient.
- Enforcement that stops or reserves the full remaining charge for open streams
  at exhaustion. Closing a local socket does not prove upstream generation or
  charging stopped. Require provider/gateway implementation evidence and a
  separately authorized controlled exhaustion test, never a paid probe here.
- A conservative funded/reserved bound including overshoot, conversion and fees
  that is at or below the approved EUR ceiling. If any term is unknown or cannot
  be bounded, the hard-Euro gate is **unverified: do not enable inference**.

Offline review can inspect sanitized policies, source, configuration exports
without secrets and synthetic accounting tests supplied by the gateway owner.
It cannot certify the live account's limits. Session duration, concurrency,
response token bounds and quota approval booleans cannot replace that evidence.

The [owner-session contract](../design/call-voice-owner-session.md) describes the
companion vccli offline tests and direct Go→Python transport fixture. All its
identities, binding values and proof bytes are synthetic; it cannot establish
a real own session, authorized call, launcher isolation or runtime PASS.

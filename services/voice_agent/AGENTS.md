# Voice agent

Explicitly dispatched speaking call participant. Owns vccli pipe media, realtime
provider transport and worker admission/control; call authorization and durable
lifecycle belong to `crates/call`.

Read `README.md`, `../../docs/INSTALL.md` and the keyless handoff contract before running it. Registrar and executor must have independent credential/process/mount boundaries; no signing parent launches the executor. Never run console mode or record audio. Never
use ambient OpenAI credentials or inference defaults. The synthetic gate uses
only its own internal Docker network, SFU, loopback mock and ephemeral credentials.
Do not modify the separate transcription service or its Python environment.

## Map

- `pod_worker.py`, `owner_token.py`: live Kubernetes pod mode (owner override DKS-210, 2026-11-17): one AgentServer runs `worker.entrypoint` per job (max 2), fresh vcd owner token per job via JWT-profile grant over an anonymous pipe; issuer from `VOICE_OWNER_ISSUER` (default unchanged, see README issuer contract), minted token's `iss` checked; signing env removed before any job process. Replaces registrar/executor/owner-binding in production.
- `backend_registrar.py`: signing registration-only AgentServer; public setup_fnc / DupFd bridge handoff.
- `owner_session.py`: strict public owner/call/participant binding and direct pinned-peer anonymous pipe receipt; no login or process launch.
- `executor.py`, `handoff.py`: independent keyless, authenticated one-shot Unix socket and monotonic bridge lease.
- `privacy.py`: shared SDK diagnostic redaction.
- `worker.py`: no registering server; independent control polling, named dispatch, lease watchdog, fenced teardown.
- `lifecycle.py`: bounded joins that never await cancellation acknowledgement.
- `vccli_media.py`: sole product media path; inherited grants, policy acknowledgement, bounded segment/epoch-fenced PCM tail drain and owned CLI cleanup.
- `test_turntail.py`: pinned-SDK turn completion, payload/padding and successor/fence/cancellation regressions.
- `audio.py`: historical direct-RTC fixture helper; never import it into the product worker.
- `control.py`: dedicated authenticated admission and heartbeat transport.
- `config.py`: explicit provider configuration and local-test boundary.
- `test_config.py`, `test_provider_contract.py`: offline URL validation and pinned SDK wire contract.
- `e2e/gate.py`: actual SDK/SFU duplex synthetic transport receipt.

## Checks

- `uv sync --project services/voice_agent --frozen --group dev`
- `services/voice_agent/.venv/bin/python -m pytest services/voice_agent/test_voice.py services/voice_agent/test_audio.py services/voice_agent/test_lifecycle.py services/voice_agent/test_owned_exit.py services/voice_agent/test_contract.py services/voice_agent/test_config.py services/voice_agent/test_provider_contract.py services/voice_agent/test_turntail.py services/voice_agent/test_vccli_media.py services/voice_agent/test_handoff.py services/voice_agent/test_owner_session.py`
- `e2e/gate.py` is historical direct-RTC transport evidence; do not run it as proof of the vccli adapter.
- For a strict no-network run, use [the offline gateway checklist](../../docs/runbooks/call-voice-newapi-offline.md); do not run the Docker gate or online dependency sync.
- Never persist audio, transcripts, provider events, credentials or raw SDK logs.
  Receipts contain scalar timing/energy and categorized failures only.

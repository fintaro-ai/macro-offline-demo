# Voice agent

Explicitly dispatched speaking call participant. Owns audio mixing, realtime
provider transport and worker admission/control; call authorization and durable
lifecycle belong to `crates/call`.

Read `README.md` before running it. Never run console mode or record audio. Never
use ambient OpenAI credentials or inference defaults. The synthetic gate uses
only its own internal Docker network, SFU, loopback mock and ephemeral credentials.
Do not modify the separate transcription service or its Python environment.

## Map

- `worker.py`: independent control polling, named dispatch, lease watchdog, fenced teardown.
- `lifecycle.py`: bounded joins that never await cancellation acknowledgement.
- `audio.py`: authorized STANDARD microphone streams and SDK AudioMixer.
- `control.py`: dedicated authenticated admission and heartbeat transport.
- `config.py`: explicit provider configuration and local-test boundary.
- `test_config.py`, `test_provider_contract.py`: offline URL validation and pinned SDK wire contract.
- `e2e/gate.py`: actual SDK/SFU duplex synthetic transport receipt.

## Checks

- `uv sync --project services/voice_agent --frozen --group dev`
- `services/voice_agent/.venv/bin/python -m pytest services/voice_agent/test_voice.py services/voice_agent/test_audio.py services/voice_agent/test_lifecycle.py services/voice_agent/test_owned_exit.py services/voice_agent/test_contract.py services/voice_agent/test_config.py services/voice_agent/test_provider_contract.py`
- `services/voice_agent/.venv/bin/python services/voice_agent/e2e/gate.py`
- For a strict no-network run, use [the offline gateway checklist](../../docs/runbooks/call-voice-newapi-offline.md); do not run the Docker gate or online dependency sync.
- Never persist audio, transcripts, provider events, credentials or raw SDK logs.
  Receipts contain scalar timing/energy and categorized failures only.

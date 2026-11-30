# transcription

## What it is

Part of Calls: the LiveKit agent worker (`macro-transcriber`) that transcribes
every participant of a call and posts the segments to
document-storage-service, plus an optional self-hosted Whisper server so the
chain needs no cloud STT.

## How it works

LiveKit dispatches the agent to a call room (`LIVEKIT_TRANSCRIPTION_AGENT_NAME`
in DSS) only when recording is explicitly enabled and S3 is configured. It runs one `AgentSession` per participant: Silero VAD finds speech, the
STT turns it into text, Resemblyzer adds a voice embedding, and each final turn
is posted to `POST {MACRO_API_URL}/call/{room}/transcript` with
`x-macro-internal-call: $INTERNAL_CALL_SECRET`. `crates/call` stores the
segments, archives them when the call ends and then writes the AI summary.

The worker requires `STT_PROVIDER` at startup. `livekit-inference` is Deepgram through
LiveKit Inference (cloud); `openai-compatible` calls `STT_BASE_URL`
(`/audio/transcriptions`), normally `whisper_server.py`. Optional
`STT_FALLBACK_BASE_URL`/`_MODEL`/`_API_KEY` add a second endpoint inside
`OpenAICompatibleSTT` (connection error, timeout, 5xx, 429 only; 60 s circuit
breaker on the primary; see `README.md`).

## Start here

- `transcriber.py`: agent, turn handling, segment posting.
- `stt_local.py`: STT selection, the OpenAI-compatible client and the
  hallucination guards (loudness floor, Whisper score gates, artefact blocklist).
- `whisper_server.py`: faster-whisper behind `/v1/audio/transcriptions`; decode
  parameters live in `DecodeSettings`.
- `eval_stt.py`: reproducible WER and silence-hallucination measurement.
- `e2e/run.sh`: real LiveKit + Egress + S3 + agent + Whisper run; see `README.md`.

## Scope

- Owns: transcription agent, self-hosted STT, STT quality policy.
- Not here: storing/archiving segments, recordings, summaries → `crates/call`.

## Recipes

- Change the model or decoding: `WHISPER_*` env (see `whisper_server.py`), then
  rerun `eval_stt.py` on the German set and update the numbers in `README.md`.
- Add an STT provider: `stt_local.build_stt`; keep it non-streaming so the VAD
  adapter applies, and keep the guards in `filter_segments`.

## Checks

- `python -m pytest services/transcription` (needs `requirements.txt` and
  `requirements-whisper.txt` deps; the tests need no model download).
- `e2e/run.sh` needs Docker; it is a manual check, not CI.

## Gotchas

- Pin `av==16.0.1` for the server: newer PyAV breaks faster-whisper 1.2.1 on
  every upload (`metadata_errors`).
- Never log transcript text; segments are personal data. Log lengths and scores.
- `streamStartedAt` re-anchors the recording timeline on the server. Batch STT
  has no word offsets, so it is the first audio frame the agent saw (±2 s).
- Do not use `language=auto` for German calls: per-utterance detection is
  unreliable on short turns.
- The agent image still needs `LIVEKIT_URL`, `LIVEKIT_API_KEY`,
  `LIVEKIT_API_SECRET`; `agent_name` must equal DSS's agent name.

## Related

- `crates/call/AGENTS.md` · `.agents/rules/observability.md`

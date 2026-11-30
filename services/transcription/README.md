# Call transcription and self-hosted STT

## Data flow of a recorded call

```text
DSS (crates/call)                        LiveKit                      storage / STT
-------------------------------------------------------------------------------------
start call ── prepare_room ─────────────▶ room
          ── dispatch agent ────────────▶ macro-transcriber joins ─▶ per participant:
          ── RoomComposite egress ──────▶ Egress ──S3Upload──▶ S3-compatible store
                                           (endpoint + path-style)     (calls/<room>/<time>.mp4)
participants speak                                                 VAD ▶ Whisper (STT_BASE_URL)
                                          agent ── POST /call/<room>/transcript ──▶ DSS
call ends ── archive_call (segments → call_record_transcripts) ── AI summary (optional)
LiveKit ── webhook egress_ended (location) ─▶ DSS stores the file on its Egress phase
Calls UI ── get_call_record ── ordered recording phases + transcript + summary
```

The worker posts absolute segment times. DSS uses them to associate each
segment with its capture phase, including when LiveKit delivers an earlier
phase's completion after the next capture has started.

## Configuration

DSS (`services/document_storage_service`):

| Variable | Meaning |
| --- | --- |
| `LIVEKIT_SERVER_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | LiveKit API |
| `CALL_RECORDING_ENABLED` | explicit capture and legacy-transcription opt-in; defaults false |
| `LIVEKIT_TRANSCRIPTION_AGENT_NAME` | `macro-transcriber`; dispatched only when capture is enabled and S3 is configured |
| `INTERNAL_CALL_SECRET` | shared with the agent; required when capture and the agent name are enabled |
| `CALL_RECORDING_S3_BUCKET`, `_REGION`, `_ACCESS_KEY`, `_SECRET` | all four configure recording storage/playback; new capture also requires explicit opt-in |
| `CALL_RECORDING_S3_ENDPOINT` | optional S3-compatible endpoint (bare `http(s)://host[:port]`) that **LiveKit Egress** must reach; set it and buckets are addressed path-style |
| `LOCAL_AWS_URL`, `LOCAL_AWS_PUBLIC_URL` | self-hosted playback: Macro presigns S3 URLs against `LOCAL_AWS_URL` (path-style) and rewrites them to the public URL; without it Macro signs CloudFront URLs |

The Egress workers receive bucket, endpoint and credentials per request from
DSS, so no S3 settings belong in the egress config. The egress and DSS bucket
must be the same bucket, and `LOCAL_AWS_URL` must serve it with the credentials
DSS signs with.

With capture disabled, both channel and meeting startup skip Egress and legacy
transcription dispatch. Existing playback remains available. The separately
invited [speaking participant](../voice_agent/README.md) never starts recording
or transcription and has no runtime dependency on this service.

Agent (`transcriber.py`, image from `Dockerfile`):

| Variable | Meaning |
| --- | --- |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | worker registration |
| `MACRO_API_URL`, `INTERNAL_CALL_SECRET` | transcript endpoint and secret |
| `STT_PROVIDER` | Required. `openai-compatible` for self-hosting or `livekit-inference` for cloud STT |
| `STT_BASE_URL` | e.g. `http://whisper-stt:8000/v1` (required for `openai-compatible`) |
| `STT_MODEL` (`large-v3-turbo`), `STT_LANGUAGE` (`de`), `STT_API_KEY` (optional, sent only if set), `STT_PROMPT` | request parameters |
| `STT_FALLBACK_BASE_URL` (unset = no fallback), `STT_FALLBACK_MODEL` (`whisper-1`), `STT_FALLBACK_API_KEY` (default: `STT_API_KEY`) | second OpenAI-compatible endpoint, used per request when the primary has a connection error, timeout, HTTP 5xx or 429 (not other 4xx). The primary then gets a 3 s connect timeout and is skipped for 60 s before being probed again. The model must accept `verbose_json` (`whisper-1` does, `gpt-4o-*-transcribe` does not) |
| `STT_MIN_RMS_DBFS` (-52), `STT_NO_SPEECH_PROB` (0.6), `STT_AVG_LOGPROB` (-1.0), `STT_COMPRESSION_RATIO` (2.4), `STT_HARD_MIN_AVG_LOGPROB` (-1.6) | quality guards |

Whisper server (`whisper_server.py`, image from `Dockerfile.whisper`, port 8000,
`GET /health`): `WHISPER_MODEL` (`large-v3-turbo`), `WHISPER_DEVICE`,
`WHISPER_COMPUTE_TYPE` (`auto`: float16 on GPU, int8 on CPU), `WHISPER_CPU_THREADS`,
`WHISPER_MODEL_DIR`, `WHISPER_API_KEY` (optional), `WHISPER_MAX_CONCURRENCY` (1),
`WHISPER_NO_SPEECH_THRESHOLD`, `WHISPER_LOG_PROB_THRESHOLD`,
`WHISPER_COMPRESSION_RATIO_THRESHOLD`, `WHISPER_VAD_FILTER`.
Any other OpenAI-compatible Whisper server works as `STT_BASE_URL` target; the
guards use the per-segment scores of `verbose_json` when present.

## German quality, measured

`python eval_stt.py --model <m> --data <dir> --threads 8` on 25 FLEURS `de_de`
test utterances (319.6 s, 517 reference words, CC-BY-4.0; first 25 of 4-25 s,
no content selection), CPU int8, 8 threads, run while the machine was busy
(RTF is therefore pessimistic). WER lowercased, punctuation removed.

| Model | WER | RTF | Non-speech controls |
| --- | --- | --- | --- |
| `large-v3-turbo` (default) | 3.29 % | 0.20 | clean |
| `large-v3` | 3.48 % | 0.66 | clean |
| `medium` | 6.96 % | 0.418 | clean |
| `small` | 7.93 % | 0.15 | clean |

`large-v3-turbo` is as accurate as `large-v3` on this set at a third of the
cost; `small` more than doubles the error rate. Raw results:
`eval-results/*.json`. FLEURS is read speech; spontaneous multi-speaker calls
will score worse, so treat this as a floor for the model comparison, not a
promise for meetings.

### Silence hallucination

With library defaults and no guard, `large-v3-turbo` on 30 s of digital silence
returns `Untertitelung des ZDF, 2020` (and the same text again on white noise;
`Vielen Dank.` on room tone). `python eval_stt.py --raw-negatives ...`
reproduces this. The shipped chain emits nothing for the same files because of
four independent layers: Silero VAD in the agent only forwards speech; the
client skips audio under `STT_MIN_RMS_DBFS` or 0.3 s; the server uses its VAD
filter, no previous-text conditioning, a temperature ladder capped at 0.4 and
Whisper's no-speech / log-probability / compression gates; and the client drops
subtitle-credit artefacts and unconfirmed sign-off phrases. A real transcript
is never replaced by a placeholder: with no speech, no segment exists.

## End-to-end check

`e2e/run.sh [N]` starts LiveKit, Egress, an S3-compatible store (versitygw),
Whisper and the agent on host ports 56379-58300, drives the real Rust adapters
(`crates/call/tests/live_stack.rs`: room, agent dispatch, recording, webhook
validation, presigned URL) while two participants join (one speaks N German
utterances, one only produces room tone), and reports: transcript WER against
the references, noise leakage, the stored MP4 and its re-transcription. Only
document-storage-service's two HTTP endpoints are replaced by `stub_macro.py`.
Needs Docker, `ffmpeg`, the eval data set, and images `macro-whisper:dev` (and
optionally `AGENT_IMAGE`). Output goes to `evidence/` (git-ignored).

## Not covered here

- AI summary: `crates/call` writes it after the call with the configured Anthropic
  models; without those keys no summary row is written and the UI keeps
  "Generating summary…". The transcript and recording still show.
- Recording preview thumbnails come from an AWS Lambda
  (`services/call_recording_preview_handler`); self-hosted deployments have none
  and the UI plays the video without a poster.

# Speaking call participant

One named `macro-voice` LiveKit Agents worker serves one current call generation.
It subscribes with `SUBSCRIBE_NONE`, then admits only server-authorized STANDARD
microphone AUDIO publications. Subscription callbacks and each decoded frame
recheck the same predicate. The SDK `rtc.AudioMixer` combines authorized streams
into one realtime session, including late joins, replacements and reconnects.
The mixed stream does not provide named speaker attribution.

The worker claims the durable generation before joining or opening a provider.
A separate monotonic watchdog fences connect/startup, control application and
heartbeat stalls. It reserves three seconds before each lease/hard deadline;
media is synchronously disabled/cleared, provider HTTP closes first, and SDK
cleanup is bounded to two seconds before release acknowledgment. Heartbeat TTL and remaining hard lifetime come from the backend database clock
and start when the HTTP request starts on the worker monotonic clock. Absolute
`expiresAt` is informational; local wall-clock skew cannot extend a generation. A failed claim,
renewal or provider connection closes the session; no retry provider or automatic
room join exists. Expiry is a worker hard deadline, independent of the SDK's
connection-recycling duration. Backend admission is responsible for the shared
capacity and rate limits across worker processes.

Pause and global output mute close provider, input and output, discard buffered
microphones and reset ephemeral conversation context. Resume starts a fresh
session. This avoids generating speech nobody can hear. Mute therefore also stops
listening. Last authorized human departure, room disconnect and invalidated
control stop the worker. It never deletes the human room.

## Dependencies and local proof

Python 3.13; frozen `uv.lock` pins `livekit-agents==1.8.11`, matching
`livekit-plugins-openai==1.8.11`, `livekit==1.2.0` and transitive dependencies.
This environment is independent of the legacy transcriber.

```sh
uv sync --project services/voice_agent --frozen --group dev
services/voice_agent/.venv/bin/python -m pytest services/voice_agent/test_voice.py
services/voice_agent/.venv/bin/python services/voice_agent/e2e/gate.py
```

The gate starts only its uniquely named internal Docker network and digest-pinned
`livekit/livekit-server` v1.13.11. A local WebSocket mock exercises the actual
OpenAI realtime protocol plugin, driven by decoded microphone PCM. Synthetic human
RTC clients publish distinct sine signals and separately subscribe to real SFU
tracks. Scalar frequency energy, interruption timing and lifecycle receipts are
written under `e2e/receipts/`. Synthetic PCM and raw SDK diagnostics remain in
memory and are discarded. No Egress, cloud model, production credential, saved
audio or recording/transcription dispatch is used. Cleanup touches only resources
created by that invocation.

A passing synthetic transport receipt does not establish language intelligence,
semantic turn quality, two-real-human acceptance, or production UI behavior.
Barge-in timings include RTC late-join setup; the receipt separately reports the
decoded-second-input-to-playout-clear interval. Provider access remains blocked
until separately authorized and gateway quotas/cost/privacy limits are approved.

## Explicit configuration

Normal mode requires all of:

- `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`: authorized self-hosted SFU.
- `VOICE_NEWAPI_BASE_URL`: explicit HTTPS NewAPI-compatible realtime base URL.
- `VOICE_NEWAPI_KEY`, `VOICE_NEWAPI_MODEL`: explicit gateway credential/model.
- `VOICE_GATEWAY_QUOTA_APPROVED=1`: operator assertion of an approved gateway gate.
- `VOICE_CONTROL_URL`, `VOICE_CONTROL_SECRET`: dedicated internal DSS admission API. Set `VOICE_CONTROL_SECRET` to the same dedicated value as
  DSS `CALL_VOICE_WORKER_SECRET`.
- `VOICE_MAX_SECONDS`: hard duration, defaults to 600 and cannot exceed 600.

The explicit fixed dispatch name is `macro-voice`; dispatch metadata contains
`callId` and `generation` UUIDs and an optional W3C `traceparent`. The worker
adopts that parent and injects it on internal control requests. Content capture
is explicitly disabled in the SDK GenAI instrumentation. The SDK exporter is
configured with `allow_pii=False`, including redaction of provider exception
details; worker spans suppress automatic exception messages/stacks. Collector delivery
remains a separate integration check. The bot identity is `bot|<generation>` with
server attributes `macro.program=bot`, `macro.voice.role=speaking` and
`macro.voice.generation=<generation>`. Ordinary client metadata/data packets never
authorize microphone intake or controls.

Only the local harness sets `VOICE_LOCAL_TEST_ONLY=1`; this accepts a loopback
provider base and does not weaken admission. It is never a product fallback.
No default OpenAI/LiveKit Cloud provider is configured. No console mode, SDK
recording, session host, transcript output, transcription model or tracing of
provider content is enabled. SDK diagnostics discard raw events and exception
payloads. Worker instrumentation records only opaque generation/outcome fields.

```sh
services/voice_agent/.venv/bin/python services/voice_agent/worker.py start
```

The internal API is `POST /call/record/{call_id}/voice/worker/{claim,heartbeat,release}`
using a dedicated Bearer credential. Requests contain generation, workerId,
dispatchId, observedStatus. Responses contain generation, controlVersion,
desiredStatus, muted, botIdentity, roomName, expiresAt, expiresInSeconds, leaseSeconds and
humanIdentities. Admission must atomically fence one worker before provider work.
Release is terminal. Paused/muted sessions keep their lease but close the provider.

## Service registration

This Python worker follows the existing transcription worker packaging pattern,
not the Rust HTTP-service crate template. It has no public port, browser API,
Kafka topic or independent database. DSS owns the authenticated internal API.
The reproducible local harness is its opt-in local stack. Infrastructure inventory,
Doppler creation, image publication and deployment remain separate explicit
operator steps; no production configuration or runtime is modified here.

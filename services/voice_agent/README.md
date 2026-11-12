# Speaking call participant

One named `macro-voice` LiveKit Agents worker serves one current call generation.
It subscribes with `SUBSCRIBE_NONE`, then admits only server-authorized STANDARD
microphone AUDIO publications. Subscription callbacks and each decoded frame
recheck the same predicate. The SDK `rtc.AudioMixer` combines authorized streams
into one realtime session, including late joins, replacements and reconnects.
The mixed stream does not provide named speaker attribution.

The worker claims the durable generation before joining or opening a provider.
An independent authenticated poll runs while RTC connect, provider start or resume
is blocked. Controls are refreshed after RTC connect and directly before opening
provider resources; a terminal removal/failure latch prevents late activation.
Only applied controls are acknowledged with `controlVersion`. Polls normally start
250 ms after the preceding response; the HTTP timeout is three seconds, so this
is not an instantaneous control-delivery guarantee. A separate monotonic watchdog
retains the old lease while HTTP is pending and rejects late renewal responses.
It reserves three seconds before each lease/hard deadline. The mandatory
`expiresInSeconds` and remaining `leaseSeconds` come from the backend's DB-time
response and are added to the monotonic HTTP-request start. `expiresAt` is parsed
for the wire contract but never compared with worker wall time. A later response
may shorten the original generation hard deadline, never extend it; pause/resume
keeps that same deadline. A response received beyond the old lease fence is
rejected before it can renew admission.

Shutdown synchronously fences custom input, disables output and clears playout
before waiting for application cancellation. Public provider realtime-session handles and connector/HTTP close stages are
independently attempted with a combined 0.5-second wait budget. Interrupt, model,
session, owned bot output-publication unpublishes and microphone closes are independently attempted with a combined
one-second wait budget. Provider session handles are retained via the plugin's
public session factory and explicitly closed; the plugin model close alone does
not close those sessions when HTTP is supplied by the caller. RoomIO also closes
its output source without unpublishing the local track, so every owned local bot
AUDIO publication is independently unpublished through the public API before
closure can be acknowledged. Remote human publications and the room are never
unpublished/deleted. With no transcription configured, the SDK final-transcript
close timeout is explicitly zero. Interrupt is skipped before successful startup,
where the SDK documents that it raises; session close still runs. Joins use `asyncio.wait`, which does not wait for a
cancellation-resistant coroutine to acknowledge cancellation. Application joins
then receive 0.2 seconds, release 0.4 seconds and control HTTP close 0.2 seconds.
The outer close join reserves 1.6 seconds for the 1.5-second stage budgets:
shutdown waits at most 2.4 seconds, subject to event-loop scheduling and synchronous
SDK calls returning. Concurrent shutdown callers join one shielded cleanup task.
The job shutdown callback is invoked unconditionally; the human room is never
deleted. The server explicitly uses isolated PROCESS executors. If resource
closure or application settlement remains uncertain, cleanup calls job shutdown
then exits only its own dedicated child process, closing its OS transports. The
exit guard requires the public job process PID to equal the current PID, a
PROCESS executor and a multiprocessing parent; it never signals another PID or
exits a shared/thread executor. A real synthetic child-process regression verifies
this boundary. A blocking synchronous SDK function or a non-running event loop cannot
be bounded by an asyncio timeout.

Successful release requires all close stages and application settlement to be
confirmed. Errors are retained as sanitized stage labels; handles and pending
close tasks remain owned until resolved. Uncertain closure sends no release and
forces owned job termination, retaining the existing backend lease until expiry.
The current API frees capacity on both stopped and error release, so it cannot
report an uncertain terminal failure without also freeing capacity. A future
backend distinction would be needed for that status; no protocol change is made
here. A public realtime-session close can re-raise an already-terminated provider
APIError. It is treated as confirmed terminal failure only after every session
task settles, independent HTTP/connector closure succeeds and all SDK/media close
stages succeed. That error remains sanitized and releases `error`; pending
closure, unknown exceptions or unclosed transport still retain the lease and
force owned-job exit. No retry provider or automatic
room join exists. Expiry is independent of SDK connection recycling. Backend
admission owns capacity and rate limits across processes.

Pause and global output mute close provider, input and output, discard buffered
microphones and reset ephemeral conversation context. The custom mixer input has
an explicit attach/detach/closed fence checked after the final awaited cleanup; authoritative
revocation replaces the SDK mixed queue and closes revoked decoded sources
through public SDK APIs. Still-authorized native streams retain their handles
with fresh iterators; full detach replaces all decoded queues. This preserves
remaining-human audio through another human's departure. Ordinary RTC
unsubscription drops only its SID; departure drops only that participant's
streams, retaining other native streams, wrappers, mixer and attached input.
RTC departure leaves the authoritative identity grant intact for reconnect.
Subscription deduplication compares the actual RemoteAudioTrack object as well
as the SID: a new object replaces the old native decoder even when the SID is
reused, and a stale unsubscribe cannot remove that replacement. Cleanup unsubscribes
every owned publication independently. Resume starts a fresh
session. This avoids generating speech nobody can hear. Mute therefore also stops
listening. Last authorized human departure, room disconnect and invalidated
control stop the worker. It never deletes the human room.

## Dependencies and local proof

Python 3.13; frozen `uv.lock` pins `livekit-agents==1.8.11`, matching
`livekit-plugins-openai==1.8.11`, `livekit==1.2.0` and transitive dependencies.
This environment is independent of the legacy transcriber.

```sh
uv sync --project services/voice_agent --frozen --group dev
services/voice_agent/.venv/bin/python -m pytest services/voice_agent/test_voice.py services/voice_agent/test_audio.py services/voice_agent/test_lifecycle.py services/voice_agent/test_owned_exit.py services/voice_agent/test_contract.py services/voice_agent/test_config.py services/voice_agent/test_provider_contract.py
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
Both RTC microphone/subscriber clients are connected before the barge-in
measurement. The event barrier waits for four seconds of active response streaming
to exclude the SDK's initial three-second AEC warmup (production defaults remain
unchanged). Cancellation must match the active 20-second response; actual
subscriber playout must clear within two seconds and more than five seconds
before its natural end. The receipt separately reports decoded-second-input to
playout-clear latency. Excluded-source tests wait for allowlist-version
acknowledgement. Pause/mute are exercised during actual audible output, and
remaining-human input is checked across another microphone's mute, unpublish and
departure. Duplicate dispatch and late release assertions exercise real
SDK dispatch against the synthetic control contract, not backend route security. Provider access remains blocked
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

Provider URLs reject missing hosts, invalid ports, unsupported schemes and
embedded credentials/query/fragment. Real mode accepts HTTPS bases; the pinned
SDK derives WSS. Its GA session dialect, semantic VAD, PCM audio and unlimited
default response-token setting must match the gateway's actual capabilities.
See the [offline gateway checklist](../../docs/runbooks/call-voice-newapi-offline.md)
for exact path rules, a credential-free network-disabled dry-run, later secret
injection and the evidence required for a hard Euro cap. Quota approval booleans
do not implement a monetary limit.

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

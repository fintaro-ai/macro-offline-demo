# Offline latency component probe (MIT, original DKS fixture)

This fixture measures the current Python `ProviderModel.session()` protocol engine,
its public `generation_created` / `message.audio_stream`, the unchanged vccli media
adapter, actual CLI anonymous pipes, vcd and a loopback SFU. It sends authorized
synthetic microphone frames over that same SFU input and the real CLI input pipe.
An actual aiohttp loopback websocket emits a controlled Realtime GA conversation.
There is no alternate direct-RTC bot output and no external provider request.

This is **not** the complete `AgentSession`, Worker, Macro launcher or runtime
handoff. No owner login, human listening, production, release installation,
provider compatibility/privacy or real question-end p95 is certified. Historical
5409ms used a different sourcequeue-end endpoint and was one paid observation,
not a p95. Fixture delays are configuration, not measurements of a provider.

## Run

Dependencies are the existing frozen Python3.13 voice-agent environment, the
existing pinned Node rtc/server/Jose packages, an offline built vcd `dist`, and
an offline vccli `go test -c ./cmd/vccli` binary containing
`TestCLIFixtureProcess`. The ordinary released vccli executable is not that test
binary. `fixture_exec.py` gives the test helper a synthetic bearer by anonymous
FD3; all other synthetic grants are freshly generated in memory. Nothing reads
an owner credential store, performs a login, signs a release or starts a paid
provider. Python packages are not installed by this script.

The LiveKit server image `livekit/livekit-server:v1.13.11` must already exist;
`docker run --pull never` prevents an implicit download. This fixture owns only
its uniquely named local container. Native networking binds to loopback and uses
a clean environment; it does not provide a network namespace egress fence.

From a fresh copy of this directory, with a fresh output directory:

```sh
env -i PATH=/usr/local/bin:/usr/bin:/bin RUST_LOG=off \
 LATENCY_COUNT=100 LATENCY_OUT=/absolute/path/new-measurement \
 LATENCY_NODE_DEPS=/absolute/path/node_modules \
 LATENCY_VCCLI_TEST_BIN=/absolute/path/vccli.test \
 LATENCY_RUNTIME_HOME=/absolute/path/empty-runtime-home \
 LATENCY_PYTHON=/absolute/path/voice_agent/.venv/bin/python \
 node /absolute/path/offline_latency/run.mjs \
 /absolute/path/vcd-dist /absolute/path/voice_agent
```

`LATENCY_SCENARIO` defaults to `all`, or selects one declared scenario.
`LATENCY_COUNT` defaults100; use1 for a smoke, which is not a distribution proof.
At most `ceil(1.5*count)` measured attempts are allowed per scenario to obtain
`count` valid samples; failures remain in JSONL and require fresh session setup.
An existing `samples.jsonl` causes an error rather than overwriting evidence.
Only the lead starts the main measurement after freezing source digests.

Public path controls are the two positional paths (`LATENCY_VCD_DIST` and
`LATENCY_ADAPTER` provide equivalent defaults), `LATENCY_PYTHON`,
`LATENCY_NODE_DEPS`, `LATENCY_VCCLI_TEST_BIN`, `LATENCY_RUNTIME_HOME` and
`LATENCY_OUT`. Defaults retain the development VM predecessor paths for local
convenience and are not a portable installation claim. The default Python path
is `<adapter>/.venv/bin/python`; default Node dependencies and fixture binary
are sibling `node_modules` / `vccli.test`. No extra package is required.

## Frozen scenarios and denominators

`SCENARIOS.json` and the output `manifest.json` list parameters before the first
trial. `first_short` uses a fresh Python process, CLI session and provider
connection for **every** measured turn; it has no hidden audio warmup. SFU/vcd
servers and the synthetic human connection are reused, so this is first media
turn, not machine cold boot. Every new media session has a fresh generation and
bot identity; a terminal generation is never reopened.

Warm scenarios each perform one separately recorded short audio warmup per
session. Normal grant renewal outside a measured turn preserves warm sessions;
`warm_renewal_multi` also renews during every active response and checks the SID,
pipes, epoch, native AudioSource and readers are preserved with zero renewal
flushes. Every reconnect after a failed attempt incurs another explicit warmup.

- `first_short`: fresh first450ms response;100ms mock VAD,40ms mock provider.
- `warm_short`: warm450ms response, otherwise identical.
- `warm_multi`: warm2050ms response, including a partial final20ms packet.
- `warm_renewal_multi`: same2050ms response plus renewal while it is active.
- `warm_near90ms`: warm1000ms response, delivered as one SDK delta, with actual
  CLI stdin OS pipe capacity4096 and an owned CLI child SIGSTOP/SIGCONT for90ms.
  Pipe transport high watermark0 exposes real pipe drain backpressure; no adapter
 100ms write or500ms turnflush limit changes. Actual maximum drain and pause
 timestamps are reported. SIGCONT is guaranteed in Python cleanup.
- `warm_vad_network`: warm450ms response;300ms VAD,120ms mock provider,
 60ms mock network delay before its first audio delta.

The output has `samples.jsonl` for terminal measured attempts, `warmups.jsonl`
for warmups, `attempts.jsonl` as the durable start journal, `manifest.json` for
planned counts and `outcomes.json` for completed scenario totals. A hard process
crash can leave a started journal item without a terminal sample; analysis must
count it as interrupted, and count remaining planned work as unattempted. It
must never silently infer100 valid samples from a successful earlier subset.
Quantiles use valid samples only with the total denominator, failures, timeouts,
restarts and warmups shown alongside. No outlier removal, no heterogeneous pooled
p95 and no adding component quantiles. Safety abortions are separate evidence.

## Endpoints and resolution

All scalar stamps are nanoseconds from Linux CLOCK_MONOTONIC:
Node `process.hrtime.bigint()` and Python `time.monotonic_ns()`. Every session
performs a Node-before / Python-stamp / Node-after roundtrip and rejects a stamp
outside that bracket. The bracket is recorded in `clock.bracket_ns` (usually
20ms owing to the harness poll); no wall clock subtraction or estimated offset
is used. The nominal OS clock resolution is nanosecond-scale, but source and
receiver frame boundaries resolve20ms; the actual scheduling delays remain in
the samples. There is no sub-frame human question-end precision claim.

- `mic_end`: timestamp immediately after the last20ms synthetic tone frame is
  accepted by the human-side `AudioSource.captureFrame`. This precisely observes
  a synthetic frame submission boundary, **not** a physical microphone's last
  sample or a human speaking boundary. The source can still contain queued audio.
- `sourcequeue_end`: completion of that AudioSource's `waitForPlayout`, before
  the synthetic silence producer starts. This is a distinct queue boundary.
- `queue_end`: timestamp immediately after `session.push_audio` of the last
  above-threshold actual CLI-input frame before mock commitment. Opus tail and
  the adapter input path are included; it is not a microphone timestamp.
- `mock_last_input`: last active SDK websocket audio append decoded by the mock.
- `commit`: mock receives the configured number of silence samples after its
  last active input frame and commits the response. It is observed input/VAD,
  not a fabricated `question_end + delay` value.
- `mock_audio_send`: immediately before sending the first websocket audio delta.
- `provider_audio`: actual client websocket `receive()` returns that first
  `response.output_audio.delta`, observed through a transparent HTTP transport
  wrapper. No payload/event content is persisted.
- `sdk_audio_frame`: first frame consumed from the public SDK audio stream.
- `cli_packet`: first resampled1920-byte packet submitted to the actual child
  stdin `write`; actual drain waits are separate.
- `native_input`: first actual nonzero frame entering native `captureFrame`.
- `sfu_signal`: first receiver20ms frame whose normalized tone correlation with
  this turn's response frequency exceeds0.3; `sfu_last_signal` is its last hit.
- `pipe_finished`: SDK generation consumed, synchronous flush and bounded
  `wait_for_playout` complete. This is pipe drain, not a native/SFU/human ack.

Every turn changes the response tone among four frequencies. Sequential turns
wait for all native input bytes and400ms receiver tail before beginning the next
question; a previous adjacent turn cannot satisfy this turn's frequency. Receiver
hit count must cover at least half the intended response frames. Opus is lossy;
exact response bytes are established at the pipe and native capture boundary,
not by a fictitious receiver byte comparison.

## Integrity and boundaries

The output adapter must report every nominal resampled payload sample, separately
counted zero padding, no discarded or unconfirmed payload, and the exact intended
playback duration. The complete actual stdin stream is SHA256-hashed and matched
in order against all actual native nonzero capture frames, including final tail
and padding. Short450ms and multi2050ms fixtures both exercise partial packets.
The receiver must correlate the response tone for a substantial part of it.

Reports retain scalar timestamps, categories, counts and digests only. Synthetic
PCM and protocol bodies exist only in RAM. Synthetic bearer/human tokens last at
most60minutes, per-bot grants retain the ordinary19/20s lease and are renewed
without media reset. They are never written to argv/env/logs/results. This timing
probe uses the test-only authenticated vcd helper, not a certified owner handoff.
On all exits it terminates its own Python process group, stops sessions, closes
native sources/readers, disconnects peers, removes its own container, and checks
container absence. A failure or cleanup failure is reported as failure.

No product code was changed. In particular no VAD policy,100ms write bound,
500ms bounded flush, clear fence, generation history or lease was shortened.
A measured slow local component alone does not authorize a product tuning claim;
first distinguish deliberate safety/media boundaries from unnecessary work.

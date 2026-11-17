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
outside that bracket. The complete Node-before/Python-stamp/Node-after triple and its exact difference are recorded in `clock` (the bracket is usually
20ms owing to the harness poll); no wall clock subtraction or estimated offset
is used. The nominal OS clock resolution is nanosecond-scale, but source and
receiver frame boundaries resolve20ms; the actual scheduling delays remain in
the samples. There is no sub-frame human question-end precision claim.

- `mic_start`: timestamp immediately before submitting the first synthetic question frame. It is a source-submission boundary, not a physical microphone sample.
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

## Signals and the bounded main deadline

SIGINT, SIGTERM and the unchanged60minute main deadline set one abort flag and
enter the same idempotent cleanup. The flag rejects waits and prevents new
sessions. The active warmup/measured trial records status `abort`; a setup abort
is separately recorded for the planned attempt. Cleanup targets only this
fixture's current detached Python process group: SIGCONT first so stopped CLI
children can terminate, then SIGTERM, a bounded5second grace, SIGKILL if needed,
and bounded driver exit confirmation. Native peers, readers, sources, vcd
sessions/server and the unique local container are then closed as on normal
exit. A required SIGKILL fallback is visible as `driver_required_sigkill`; it is
not confused with a graceful exit. Resource cleanup failures remain failures.
There is no direct process.exit before cleanup.

`test_shutdown.py` provides three regression cases: SIGTERM, SIGINT and injected
hard deadline while the fixture's actual owned CLI is SIGSTOPped and its stdin
pipe is backpressured. The controlled injection is accepted only with
`LATENCY_TEST_ONLY=1` and `LATENCY_COUNT=1`; it never changes the ordinary60minute
main deadline or any product safety deadline. A fresh output directory is used
for each case. Tests verify the specific driver/CLI PIDs are absent, the unique
container is absent, cleanup categories are empty and the warmup abort is
journaled. No foreign PID, process pattern or container pattern is killed.


## Reproduce shutdown checks and reconcile a batch

Shutdown checks launch real local fixture resources; `--help` prints usage and
exits without launching them. Supply every dependency explicitly, including the
fresh Python interpreter, so no predecessor development default is selected:

```sh
env -i PATH=/usr/local/bin:/usr/bin:/bin RUST_LOG=off \
 LATENCY_NODE_DEPS=/absolute/path/node_modules \
 LATENCY_VCCLI_TEST_BIN=/absolute/path/vccli.test \
 LATENCY_PYTHON=/absolute/path/voice_agent/.venv/bin/python \
 LATENCY_ADAPTER=/absolute/path/voice_agent \
 LATENCY_VCD_DIST=/absolute/path/vcd-dist \
 python3 /absolute/path/offline_latency/test_shutdown.py \
 --output-root /absolute/path/new-shutdown-receipts
```

For the measured campaign, run the scalar auditor from this directory:

```sh
python3 audit_run.py /absolute/path/new-measurement --out /absolute/path/audit.json
python3 -m unittest -v test_summarize test_audit_run
```

The audit reconciles starts, measured terminals, warmups in the same session,
completion/integrity, clock brackets, fixture parameters and scenario outcomes.
It rejects missing starts, interrupted attempts, unknown or duplicate records,
invalid warmup receipts and missing outcomes. Failed setup attempts remain in
the denominator; they cannot be silently replaced. The audit distinguishes `complete_verified` for the declared batch from
`distribution_verified`, which additionally requires count>=100. A count1 smoke
is never a 100-sample distribution. Preserve incomplete and failed campaigns separately
when restarting; do not pool their quantiles into a replacement campaign.


## Failed attempts and bounded local recovery

Every measured attempt is journaled before session setup. Setup failures carry
a scalar phase (`driver_boot`, `media_admission`, `native_reader_start`, `clock`)
and remain failures in `samples.jsonl`. A failed attempt may force cleanup of
only the fixture's own detached process group and exactly matched local native
session before a new session starts. `recoveries.jsonl` records this explicitly
as `forced_local_cleanup=true`, `adapter_closed_receipt=false`, with scalar
cleanup failures. This is harness resource recovery, never a successful product
leave receipt. Unknown sessions, unclosed resources or failed recovery remain
fatal. The ordinary successful session still requires the scoped leave receipt.

With the same five explicit dependency variables used above, run the separate
fault-injection regression using `python3 test_recovery.py --output-root <new-dir>`.
It removes an actual owned reader or kills its own Python driver, requires one
visible failed setup followed by two valid fresh first turns, and verifies that
owned child PIDs and resources are gone. Injection is limited to test-only count2
first-short runs; it is disabled in distribution campaigns. Count<100 reports
`SMOKE_ONLY`; count>=100 may report the local synthetic distribution result only
after all declared targets and cleanup complete. Neither label certifies a real
provider or human latency distribution.


The fixture waits up to45s for `boot_ready` before creating any grant. This is
only interpreter/dependency setup; ordinary admission, lease, pipe, flush and
media deadlines are unchanged. A12s fixture setup limit previously timed out
under shared-VM load when an isolated import took18.718s; those attempts remain
failed in their original campaigns. Setup duration is outside mic_start→SFU;
first_short is the first media turn of a fresh process/session, not a machine
cold-start benchmark. Precompiled public dependency bytecode is an ordinary
installation artifact and is not a product-code modification.

When scenarios run in separate fixture processes, each has its own local SFU,
peer, manifest and receipt. Declare the entire scenario list before starting,
retain every original directory, and reconcile them independently before any
combined report. Quantiles remain separate; do not pool their transport samples.


`TIMING-CONTRACT.json` is the machine-readable scalar evidence contract used by
`audit_run.py`. It defines mandatory markers, their proven partial order, full
clock brackets, complete payload/digest/renewal/backpressure evidence, session
isolation, warmup completion before the next question begins, and every start,
terminal and outcome. It binds analysis to structurally and temporally consistent
local synthetic evidence; matching scalar values do not authenticate events
cryptographically. After all checks, any validation error anywhere in that fixture-process report
withholds every scenario's success quantiles and sets validated_valid=0. The
previous recordwise count remains separately visible. Ordinary correctly
recorded failures/timeouts/aborts are not validation errors; their successful
counterparts can still have conditional quantiles. All raw records and
denominators remain visible.

Independent asynchronous source and input boundaries have no fabricated total
ordering. Signed intervals and their `negative_count` remain visible; they are
not trimmed as outliers. Provider→CLI→native→receiver has its actual proven
order. The auditor covers one fixture-process manifest at a time; separate
processes have independent session-number namespaces and must be reconciled
separately before aggregating scenario reports without pooling observations.
Legacy campaigns missing the new markers remain readable as incomplete evidence.


Active renewal is processed by the Python control reader while a managed finish
task waits for generation/playback. The actual `media.renew` records started_ns,
completed_ns and during_response; both timestamps must lie after native input
and strictly before pipe_finished. A queued Node request alone is not evidence
of active renewal. Contract V3 rejects missing or late actual renewal receipts.
Managed finish tasks retain their own trial and are cancelled on close. Renewal
promises attach rejection handlers immediately; a retired trial cannot mutate a
successor session. Other unhandled rejections enter bounded failclosed cleanup.
Only scalar owned-resource IDs are journaled for exact crash cleanup.

`LATENCY_MAX_ATTEMPTS` may explicitly set a predeclared per-scenario attempt cap
between the valid count and1000. Default remains ceil(1.5*count); the manifest
records the actual cap. A continuation campaign may declare100valid/max300before
starting when an earlier case was incomplete. Preserve every earlier failure
and incomplete batch separately; never pool it into a favorable replacement.
No media, write, flush or lease deadline changes. The original19/20s,100ms and
500ms fences remain. `test_renewal_failure.py` exercises early rejection and the
next valid session; follow its --help for explicit dependency controls.

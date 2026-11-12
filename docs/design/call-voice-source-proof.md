# Call voice source proof

Current media integration: [vccli/vcd contract](../design/call-voice-vcd-contract.md).
The product worker now uses vccli pipes and requires signed source/lease policy
acknowledgement. Previous direct-RTC mixing, output and SFU receipts below are
historical; they do not prove this adapter or authorize real-provider use.


The source preserves production-line base
`bc8218c719f80a37a708ee5972235adc8dbb6c9c`. Worker hardening was reviewed at
`9f91b297077231095213b61fbddc7827b02b58af`; the retained receipts below describe
that worker snapshot. The [integration checkpoint](../../services/voice_agent/proof/integration-checkpoint.json)
records focused checks and the deliberate harness delta. The independent
integrated replay passed as recorded below. No publication, deployment or production acceptance
is implied.

The later [offline gateway review](../runbooks/call-voice-newapi-offline.md) adds
URL validation and pinned SDK wire-contract tests. It changes `config.py`, so the
historical source/image manifests below do not match the complete current source.
No new SFU run or image build is claimed for that follow-up; retain these receipts
as evidence for their recorded snapshots only.

## Retained worker evidence

The [final transport receipt](../../services/voice_agent/proof/transport-pass.json)
has SHA-256
`b3890d1c061711981fac6df1f184f0edaeb79ab5d792ec0e0cbf5415c8d3443a`.
All 30 checks passed with unchanged source and no cleanup failures. The
[source manifest](../../services/voice_agent/proof/final-source.json) has SHA-256
`cd707b0d018053acc21a41234a2ed3c0cc5c08d899ee6bc224b4f3a28cb5c31f`.
It binds the receipt to runtime, harness, dependency and test source hashes.
Both passing receipts and all 14 failed scalar receipts remain in
[`proof/`](../../services/voice_agent/proof/); the
[proof guide](../../services/voice_agent/proof/README.md) explains the failures
and subsequent corrections. No audio, transcripts, credentials or raw logs are
part of this proof.

The worker snapshot passed 62 focused tests. The integrated source passed those
same 62 tests plus the committed Rust-serialization fixture regression (63 total).
Reproduce from the repository root:

```sh
uv sync --project services/voice_agent --frozen --group dev
services/voice_agent/.venv/bin/python -m pytest services/voice_agent/test_voice.py services/voice_agent/test_audio.py services/voice_agent/test_lifecycle.py services/voice_agent/test_owned_exit.py services/voice_agent/test_contract.py -q
```

Runtime source hashes match the reviewed worker head, including `worker.py`
`4c2ebdcdc1a3fe239c29aa2ff7a4819d1d242a7058ed8cd6b9e46d2411c6e604`
and `control.py`
`fe940c8e75fcdd8d21f38117d6d7c679d4d84dbe7fc1e169bb6c2ba689e61ec6`.
The integrated harness additionally preserves the earlier RTC-eviction scenario
(provider closure, surviving human room and no zombie bot), and its mock returns
remaining lease capped by expiry. These deliberate harness changes are outside
the immutable 30-check receipt; the separate 33-check integrated receipt covers
them. The parent relative-duration test is superseded by the worker
`test_relative_control_duration_is_mandatory_and_bounded` and the committed
Rust fixture test. No generated Rust, web or SDK contracts changed during integration.

The isolated transport reproduction requires Docker:

```sh
services/voice_agent/.venv/bin/python services/voice_agent/e2e/gate.py
```

Run one gate at a time. It creates unique local resources, uses synthetic
microphones and a deterministic loopback realtime protocol peer, and cleans up
only resources it created. It needs no real provider credentials. The SFU image
is v1.13.11 at digest
`25cd902de7cacbd5f1f779f6a6ac1eae20ba8f56b0935934ce6b0ab80d1e3d20`;
the actual Agents/OpenAI plugin is 1.8.11 with RTC 1.2.0.

In the historical 30-check receipt, both synthetic clients heard replies.
Against the same active 20-second response,
barge-in cancellation measured 252 ms and subscriber playout clearing 614 ms
(363 ms from decoded second-microphone input), with 15,237 ms until natural end.
The SDK's supported initial three-second AEC warmup remained enabled; a
four-second active-response barrier excluded that warmup from this measurement.
This establishes neither a first-turn interruption bound nor acoustic echo
cancellation. Audible pause and mute cleared playout in 490 ms and 389 ms,
closed provider sockets and unpublished owned output tracks. Human audio still
worked after bot removal.

## Independent integrated replay and local packaging

The independent replay of tested source
`febe9f85fd8a1a529e96f4a5ff490ba77aa5ab60` passed 63 focused tests in 3.35 seconds
and all 33 strong SFU/SDK/mock checks at 03:22:22 UTC. The preserved
[actual receipt](../../services/voice_agent/proof/root-integration-pass.json) has
SHA-256 `30173cdae40b77f31301e89a4e5162ec0749fc62083f54023aa4d0438724cd48`.
There were no cleanup failures or diagnostic categories. The restored RTC
eviction checks passed. Cancellation measured 258 ms, actual subscriber playout
clearing 625 ms, pause 599 ms, mute 409 ms and shutdown for the synthetic
seven-second expiry 4,055 ms. These are measured synthetic bounds subject to the
same initial AEC warmup boundary above.

The [packaging proof](../../services/voice_agent/proof/image-build.json) records
a successful local frozen/no-dev build using the official digest-pinned
`ghcr.io/astral-sh/uv:0.9.30-python3.13-bookworm-slim` base. The earlier nonexistent
base failed before an image was built. Python 3.13.11 and uv 0.9.30 successfully
used the unchanged lock. Network-none UID 65532 probes passed imports, privacy,
default fail-closed configuration and dev-dependency absence. The local image
`macro-voice-worker-image-fix:02ec92be39e6` has ID
`sha256:e15ccc5d3fd44b85dbbc0cb9f954f2643d2b11afcb8498e4e2ed00a79076cdd9`;
it is unpublished and undeployed.

The [publication checkpoint](../../services/voice_agent/proof/publication-checkpoint.json)
verifies all eight integrated image inputs and all eleven Python hashes from the
integrated receipt. Python/runtime/harness source stayed unchanged through this
Dockerfile/docs/proof follow-up; tests were not repeated. Historical manifests
and receipts are preserved without rewriting their earlier checkpoint claims.

## Control and runtime boundary

The SFU harness uses a mock controller. It does not prove combined Rust HTTP
authorization plus SFU end-to-end behavior. The separate Rust-serialized worker
response check exercises Python `Control.parse`, including mandatory
`expiresInSeconds`, actual remaining `leaseSeconds` and worker clock offsets.
The worker anchors both relative budgets to monotonic request start. It rejects
late lease renewal and never extends the generation deadline across resume.

The committed [`rust-worker-control.json`](../../services/voice_agent/fixtures/rust-worker-control.json)
was emitted by the actual Rust service heartbeat test with an intentionally offset
DB clock. Its consumer is [`test_contract.py`](../../services/voice_agent/test_contract.py).
Regenerate only this fixture using the existing isolated local Rust/DB setup:

```sh
env -u SQLX_OFFLINE DATABASE_URL=postgres://postgres@127.0.0.1:32808/macro_voice CARGO_TARGET_DIR="$PWD/.local/rust-target" CARGO_BUILD_JOBS=2 CARGO_PROFILE_DEV_DEBUG=line-tables-only VOICE_INTEROP_FIXTURE_PATH="$PWD/services/voice_agent/fixtures/rust-worker-control.json" cargo test -p call --all-features worker_response_uses_database_relative_budgets_despite_wall_clock_offset
services/voice_agent/.venv/bin/python -m pytest services/voice_agent/test_contract.py -q
```

The fixture producer needs the existing isolated dev DB for compile-time SQLx
validation; the test itself uses mocked ports. An initial offline-test attempt
failed because baseline test-only queries have no offline metadata (93 compiler
diagnostics). The corrected isolated-DB command passed the one targeted test
(423 unit tests and four live-stack tests filtered out). The regenerated fixture
was byte-identical. No cache files were regenerated or removed.

The fixture proves serialization interoperability, not HTTP routing or SFU
integration. Web/SDK checks and browser captures from the preceding checkpoint
remain applicable because those source files and contracts are unchanged.

Normal serving requires explicit SFU configuration, a dedicated internal control
secret, explicit NewAPI base/key/model and quota approval. The dispatch name is
fixed to `macro-voice`. See the [runbook configuration](../runbooks/call-voice.md#configuration-prerequisites)
for the exact environment names and the recording-off default. The server-held,
room-scoped job JWT lasts one hour; the application deadline is at most 600
seconds, with a separate short lease. Removing a participant does not revoke
that JWT. The [credential review](../runbooks/call-voice.md#rtc-credential-lifetime)
remains necessary before production use.

Authenticated read-only gateway catalog inspection showed 143 entries, with 10
matching the realtime filter. Candidate `gpt-realtime-2.1` had missing metadata,
zero endpoint rows, three channel/group bindings and only a generic `openai`
endpoint label. Pricing required superadministrator access. The UI showed no
API keys, no requests and a zero balance. These are UI/catalog observations. It involved no key creation, key reading or inference. Catalog
visibility does not grant API permission or establish WebSocket/audio/cancel
support. Dedicated service credentials, approved funded hard quota/pricing,
data-processing terms and region remain required.

## Acceptance limits

These receipts establish isolated synthetic transport and focused worker
regressions. They establish no semantic quality, real-human acceptance, real
provider capability, production UI acceptance, collector delivery or published
worker image. The inherited 30-check receipt remains historical evidence; the
separate integrated receipt records the final source replay.

Prior broad workspace preparation failed in native LibreOffice bindings because
Clang could not find `stddef.h`; unrelated baseline formatting/dependency checks
also failed. Those failures are not a green repository gate. All 3,619 baseline
SQLx cache files and new voice metadata must remain preserved; broad generation
and unrelated workstation repairs are outside this integration.

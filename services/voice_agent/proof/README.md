# Isolated worker proof

The later [offline gateway review](../../../docs/runbooks/call-voice-newapi-offline.md)
changes `config.py` and adds focused tests. The manifests/images in this directory
attest to historical snapshots, not the complete current source. That follow-up
does not rerun the SFU harness or rebuild the image.

The parent worker text was captured read-only in two identical byte captures;
`snapshot.json` records the initial checkpoint and source hashes. The later
mandatory relative-duration contract was copied separately from the parent;
`control-contract.json` records its hash. No parent files were written.

`transport-pass.json` is the historical 30-check Docker SFU + pinned SDK/plugin + loopback
realtime protocol receipt. It records every Python source hash and asserts they
were unchanged during the run. `passed/` keeps both passing runs; `failed/`
keeps every failed scalar receipt. There is no saved audio, transcript, raw SDK
or provider log, or credential. The early receipts expose actual failures, not
semantic or production results.

That worker gate passes correlated barge-in against a long active response,
post-warmup subscriber playout clearing, audible pause/mute with output
unpublication, both resumed microphones, microphone mute/unpublish/departure,
reconnect/replacement, simultaneous microphones, still-connected human grant
revocation, kind/source exclusions after version acknowledgement, duplicate
dispatch, stale release ownership, removal, provider failure and hard expiry.
Duplicate/release ownership exercises the loopback control contract; it does not
prove the real Rust route authorization matrix.

Failed runs identified and drove fixes for SDK realtime-session ownership,
ordinary RTC departure unnecessarily rebuilding survivors, native track objects
replaced under the same SID, stale owned output publications, multi-track
spectral analysis and the pinned mute-event argument order. The final privacy
audit also found and closed the stdlib asyncio abandoned-future error route.
The older broad backend-test interruption mentioned in the upstream review is
outside this worktree and was neither overwritten nor rerun.

## Reproduce

From this worktree, with Docker available:

```sh
uv sync --project services/voice_agent --frozen --group dev
services/voice_agent/.venv/bin/python -m pytest services/voice_agent/test_voice.py services/voice_agent/test_audio.py services/voice_agent/test_lifecycle.py services/voice_agent/test_owned_exit.py -q
services/voice_agent/.venv/bin/python services/voice_agent/e2e/gate.py
```

No provider environment or credentials need to be supplied to the gate. It uses
only its unique internal Docker network/SFU, loopback HTTP/WebSocket peer and
in-memory synthetic credentials. Cleanup addresses only resources created by
that invocation. `owned-resources.json` audits exact names from this run's
receipts, without pruning shared resources. `checks.json` records actual results.
The README documents the normal serving environment and internal endpoint paths.

## Guarantees and limits

Independent authenticated control polling continues through blocked RTC/provider
startup. Fresh control is checked after connect and immediately before provider
allocation. DB-relative durations are measured from monotonic HTTP request
start; responses cannot extend an expired lease or the original generation hard
deadline. Pause/resume preserves that hard deadline; worker wall-clock offsets
are covered by regressions.

After a terminal fence, media is disabled/revoked before joining canceled work.
Public provider-session close has a 0.1-second grace, then independent hard HTTP
close uses at most another 0.4 seconds. SDK/model/microphone/output-unpublish
stages share one second. The outer close join reserves 1.6 seconds; application
joins get 0.2 seconds, release 0.4 seconds and controller close 0.2 seconds, for
at most 2.4 seconds of awaited cleanup. Uncertain cleanup skips release and ends
only its guarded dedicated job subprocess; a real synthetic child-process test
verifies the exit boundary. These asyncio bounds require synchronous calls and
the event loop to return; they do not bound OS starvation or provider-side
accounting after a socket closes. Poll delivery includes network latency and
its three-second HTTP timeout, so control changes are not instantaneous.

The SDK's initial three-second AEC interruption warmup stays enabled; the gate
waits for four seconds of the same active response before measuring barge-in.
The local protocol peer implements deterministic synthetic turn/cancel behavior.
No language, semantic turn quality, real human speech, acoustic echo cancellation,
production provider rights, funded quota, privacy/DPA/region or browser UI
acceptance is established. Trace collector delivery and image publication remain unverified. The separate
[root integration receipt](root-integration-pass.json) records the independent
final source replay: 63 focused tests and all 33 SFU/SDK/mock checks passed,
including RTC eviction, with no cleanup failures. The [image proof](image-build.json)
records the successful local build and offline nonroot probes; the image remains
unpublished. The [publication checkpoint](publication-checkpoint.json) verifies
eight image input hashes and eleven unchanged Python source hashes. Earlier
manifests and their pending-gate wording remain historical checkpoint evidence.
See the [source proof](../../../docs/design/call-voice-source-proof.md) for
integration checks and the separate Rust/SQLx/generated API/UI boundary.

The worker sends no release when closure is uncertain because the current API
frees capacity on both stopped and error release. Reporting uncertain failure
without freeing the lease would require a separate backend distinction; no new
control protocol was introduced here beyond consuming the parent's mandatory
relative durations.

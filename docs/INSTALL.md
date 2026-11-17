# Voice bridge installation contract

This describes the implemented source interfaces for the voice service.
It does not authorize deployment or certify a launcher/image. See the detailed
[handoff protocol](design/call-voice-keyless-handoff.md) and
[vccli/vcd contract](design/call-voice-vcd-contract.md) and the
[regular owner-session provider](design/call-voice-owner-session.md).

Install the frozen Python 3.13 environment in `services/voice_agent`. The image
has no automatic worker start: explicitly choose one of the separate roles.
Public CLI shape (FDs contain secrets already injected by the launcher):

```text
python backend_registrar.py --socket /run/voice-slot/job.sock --auth-fd 3 start
python executor.py --socket /run/voice-slot/job.sock --auth-fd 3 --owner-binding /run/voice/public-binding.json --owner-socket /run/owner-slot/proof.sock --owner-sender-pid <trusted-pid> --owner-sender-uid <trusted-uid>
```

Registrar, session provider and executor are independently supervised processes
in separate security domains;
the registrar must never start or be the signing parent of the executor.
The independent supervisor pins both provider/executor process identities and
permits executor connection after `voice owner provider ready`; neither provider
nor registrar launches the executor. Before starting registration, provision the
executor socket; its scalar `voice executor ready` stdout line
signals socket availability. `voice executor terminal stopped|unsafe` reports
only categorized lifecycle completion. A terminal socket remains available for
receipts until supervisor termination; it cannot accept a successor generation.

The registrar receives only LiveKit backend registration configuration
`LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, its dedicated bridge-auth
pipe and fixed socket path. It rejects executor provider/control/owner environment
configuration. Its public Python `build_server(setup_fnc=...)` requires a hook
that populates each SDK `JobProcess.userdata["voice_handoff"]` with `socket` and
`auth_fd`. The included callable `BridgeSetup(path, DupFd(read_fd))` performs the
explicit FD transfer for the CLI. An operator launcher may supply an equivalent
public setup hook; the hook must not place secret bytes in userdata or logs.
The one-shot DupFd/registrar slot cannot be reused across SDK jobs.

The executor receives existing explicit provider/control configuration from the
[service guide](../services/voice_agent/README.md#configuration-and-authorization),
a separate fresh anonymous owner pipe directly from the independently started
`vccli owner-handoff` via the pinned local socket/peer and public binding, and its
dedicated bridge-auth pipe via `--auth-fd`. The old environment-only
`VOICE_VCD_OWNER_TOKEN_FD` entry is rejected. The unchanged internal consumer
requires at most 16 KiB, EOF and 3 seconds. Owner and bridge pipes must have
different underlying inodes. No owner pipe traverses SDK setup/userdata. The bridge-auth value is independently generated for this
slot and shared only between these two roles through their respective pipes;
it must not reuse worker Bearer, owner login or signing material. All secrets
remain in memory/anonymous pipes. The executor rejects presence of
`LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` or `LIVEKIT_WORKER_TOKEN` before importing
the SDK and closes inherited descriptors >=3 except its explicit bridge-auth pipe before creating an event loop; the owner
read pipe is subsequently received directly, consumed and closed. Owner proof is consumed only by the
existing grant path. Stdio must be a sanitized logging/control channel, never
an alternate secret source.

The K8s administrator owns and must verify these runtime requirements:

- Independent launcher/process ancestry and separate UIDs, PID and mount
  namespaces for registrar and executor; no shared signing credential env,
  files, secret volumes, process inspection or `/proc` access to the signing
  role. Moving only the Python parent is insufficient.
- An isolated, permissioned Unix-socket directory with exactly this slot's
  authorized peer access. Separate UIDs require an explicit ACL or trusted
  launcher permission adjustment after readiness: grant only the registrar UID
  traverse permission on the dedicated directory and read/write permission on
  this socket (for example a per-UID POSIX ACL), then start the registrar. The
  executor creates the socket with umask 077; the source grants no broad
  group/world access. Do not change permission on a shared parent directory.
- Strict FD admission: only sanitized stdio, the per-role bridge-auth pipe and
  executor owner pipe. No leaked signing/backend/provider/owner descriptors
  across roles. The executor also closes unlisted inherited FDs defensively.
- The same approved existing regular owner session/configuration is made
  directly available to provider and executor, with the same serialized refresh
  lock; no credential-file copy/export, automatic login or fixture identity.
  Every executor CLI invocation uses the same public binding and explicit OIDC
  flags. No registrar signing mount may appear there. Pin both provider/executor
  kernel PID/UID views and trusted read-only binding, dedicated socket ACLs and
  fresh one-shot slot. See the complete owner-session contract.
- Capacity one per role/slot, no restart into the same job/socket/auth identity,
  and no new generation after terminal. Stop/reap both old roles and all owned
  CLI descendants before reprovision. Unsafe cleanup blocks capacity release;
  a process exit alone is not cleanup confirmation or permission to reuse it.
- SIGTERM/SIGINT grace for the executor's bounded cleanup; containment/reaping
  of descendants if cleanup is uncertain. Registration and transport probes,
  admission/FD/cleanup acceptance, OCI provenance, SBOM, scans, release and
  deployment remain administrator gates.

The source checks do not prove those runtime requirements. Do not start either
role against an SFU/provider as an offline validation. Use the credential-free,
network-isolated [runbook](runbooks/call-voice-newapi-offline.md). Real owner,
provider compatibility/privacy, the hard funded total EUR limit and explicit
human acceptance remain separate gates.

Offline owner-source checks additionally include `services/voice_agent/test_owner_session.py`.
Build the companion vccli feature source with `go build ./cmd/vccli`, run its
focused `go test ./internal/owner ./internal/auth ./cmd/vccli`, and follow
`docs/OWNER_HANDOFF.md` there for the synthetic cross-language test helper.
No real login, SFU, provider or worker start is part of offline installation.

For complete source acceptance, [prepare the companion Go helper and connect it](runbooks/call-voice-newapi-offline.md#prepare-the-mandatory-cross-language-owner-helper)
using the explicit public `VOICE_OWNER_SENDER_TEST_BIN` assignment inside
`env -i`. An exported variable alone is discarded. The complete Python run must
include `test_real_go_sender_python_consumer_and_bound_executor` with **no skip**;
otherwise cross-language acceptance is incomplete. No real worker is started.


### Focused provider-output regression

After the frozen voice-agent dependency installation above, run
`services/voice_agent/.venv/bin/python -m pytest services/voice_agent/test_vccli_media.py -k provider_transport_chunk -q`
through the credential-free network-disabled launcher in
[the offline checklist](runbooks/call-voice-newapi-offline.md). These regressions
exercise valid provider deltas longer than100ms, exact20ms CLI packets and an
epoch change during output; they start no provider, SFU or account session.
The complete adapter module remains the focused compatibility check.

### Focused turn-completion regression

After the same frozen installation, run
`services/voice_agent/.venv/bin/python -m pytest services/voice_agent/test_turntail.py services/voice_agent/test_vccli_media.py -q`
through the same credential-free network-disabled launcher. These synthetic
checks use the real pinned SDK and child pipes to cover short/partial turns,
ordered tail delivery, padding, repeated flush, early successor capture and
fence/cancellation races. They contact no provider or SFU. Run the complete
worker suite and mandatory owner helper separately as described above; the
focused command does not replace them. A successful `wait_for_playout()` here
acknowledges CLI pipe drain only. Native SFU/receiver and human playout remain
separate acceptance boundaries.


## Synthetic offline latency component probe

The optional [latency fixture](../services/voice_agent/e2e/offline_latency/README.md)
uses the frozen SDK and real vccli pipes/vcd/loopback SFU with a synthetic Realtime
WebSocket. Follow its explicit public dependency/build paths and clean-environment
command; it never reads owner credentials or contacts an external provider.
It records separate frame-submission, sourcequeue, SDK-inputqueue, mock commit,
provider-wire, SDK-frame, CLI, native capture and receiver boundaries. Run each
predeclared scenario with at least100 valid samples, retaining failed attempts
and separate warmups. Frame timing resolves20ms; mock results do not establish
real provider/human p95 or the2s target. This is a ProviderModel/media component
probe, not full AgentSession, Worker, launcher or owner-runtime acceptance.
The known incomplete fresh vcd offline install remains a separate release gate.

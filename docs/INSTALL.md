# Voice bridge installation contract

This describes the implemented DKS-481 source interfaces for the voice service.
It does not authorize deployment or certify a launcher/image. See the detailed
[handoff protocol](design/call-voice-keyless-handoff.md) and
[vccli/vcd contract](design/call-voice-vcd-contract.md).

Install the frozen Python 3.13 environment in `services/voice_agent`. The image
has no automatic worker start: explicitly choose one of the separate roles.
Public CLI shape (FDs contain secrets already injected by the launcher):

```text
python backend_registrar.py --socket /run/voice-slot/job.sock --auth-fd 3 start
python executor.py --socket /run/voice-slot/job.sock --auth-fd 3
```

These are two independently supervised processes in separate security domains;
the registrar must never start or be the signing parent of the executor.
Provision the executor first; its scalar `voice executor ready` stdout line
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
a separate fresh owner pipe via `VOICE_VCD_OWNER_TOKEN_FD`, and its dedicated
bridge-auth pipe via `--auth-fd`. Owner and bridge pipes must have different
underlying inodes. The bridge-auth value is independently generated for this
slot and shared only between these two roles through their respective pipes;
it must not reuse worker Bearer, owner login or signing material. All secrets
remain in memory/anonymous pipes. The executor rejects presence of
`LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` or `LIVEKIT_WORKER_TOKEN` before importing
the SDK and closes inherited descriptors >=3 except its explicit auth/owner
pipes before creating an event loop. Owner proof is consumed only by the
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
- A fresh owner proof from the approved regular owner and trusted vccli config
  mounted only to the executor; no automatic login, secret export or fixture
  identities. No registrar signing mount may appear there.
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

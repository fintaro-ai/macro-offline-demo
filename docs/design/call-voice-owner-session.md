# Regular owner session and one-job pipe delivery

This source contract adds the missing session provider to the existing
[keyless handoff](call-voice-keyless-handoff.md). It is an offline-reviewed source
interface, not evidence of a current login, call authorization, launcher
isolation, deployment or runtime acceptance.

## Three independently supervised roles

1. The backend registrar signs only SDK registration and transfers only its
   dedicated bridge-auth FD via public `setup_fnc` / `DupFd`.
2. `vccli owner-handoff` uses the **existing ordinary refresh-token login of the
   same approved owner**. It accepts no fixture bearer, machine-key credential,
   shared human login, identity creation, grant creation or token-export request.
   It starts no process. Its operator-bound, one-shot Linux `SOCK_SEQPACKET`
   socket sends only a new anonymous pipe read descriptor via `SCM_RIGHTS`,
   directly to the independently launched executor.
3. The executor verifies the sender's kernel PID and UID, requests the SHA256 of
   the exact public binding file, accepts exactly one anonymous read FD and
   immediately consumes it using the existing 16 KiB / 3 s / EOF consumer.
   The read FD closes on success and every failure. The provider retains no
   read copy after transfer and closes its bounded writer to signal EOF.

The provider verifies the receiver's exact kernel PID and UID **before** accessing
the normal credential store. These are operator-supplied process identities,
not command-line self-assertions from a peer. Kernel peer credentials are checked
both ways. A PID alone, UID alone, FD number or public digest does not prove
isolation. The administrator must pin both process identities in their actual
PID/user namespace views and prevent process replacement/PID reuse. No shared
signing mounts or process inspection access to the registrar may be admitted.

The provider refreshes through HTTPS at the fixed issuer, with redirects and
foreign token endpoints denied. Only a pinned public RSA JWKS can verify the
RS256 access token: exact issuer, audience and project, owner subject, scoped
`vc.user` and expiry are mandatory. The configured project role claim takes
precedence; only its absence permits the existing generic project-role claim,
always together with the verified vcd project audience. Another project-named
role claim never substitutes for this role. Existing `nbf`/`iat`, when supplied, must be
valid and cannot be in the future; neither optional claim nor an arbitrary
issued-at age limit becomes a new login prerequisite. Fresh proof retrieval is
enforced by the regular refresh on every provider handoff. No decoded claim,
historical role or fixture value establishes an owner. A regular refresh-token
rotation uses only the existing normal credential store and shared lock; the
access proof remains in process memory and its anonymous pipe. There is no
`print-token`, token-file output, secret environment or SDK userdata path.

## Public, immutable operator binding

Both roles and every vccli invocation consume the same **byte-identical public**
JSON file, in a trusted read-only mount with no group/world write permission;
use a regular file, not a symlink. It contains no credentials or private JWK
fields. Unknown and duplicate JSON fields fail closed. Standard public
`key_ops=["verify"]`, `x5c`, `x5t`, `x5t#S256` and `x5u` metadata may accompany
the pinned RSA key; certificate metadata is inert and never fetched or used as
another trust root. Private parameters and contradictory key use remain denied.

Required fields:

| Field | Requirement |
| --- | --- |
| `version` | integer 1 |
| `issuer` | `https://auth.servas.ai` |
| `audience`, `projectId` | `397905995252106880`, the existing vcd project |
| `clientId` | `397905997802309248`, the existing regular vccli client |
| `ownerSub` | explicitly approved regular owner, never inferred from historical human roles |
| `vcdServer` | exact secure `wss://` vcd address; not the LiveKit server |
| `target` | `livekit/<confirmed-alias>/<exact-room>`; no product-derived alias |
| `humanIdentities` | exactly two distinct approved humans; never bot identities |
| `identity` | exactly `callId`, `generation`, `dispatchId`, `roomName`, `agentName`; canonical UUIDs for call/generation; agent `macro-voice` |
| `jwks` | public RSA verification keys, with unique `kid`; no private parameters |

`target` must name the exact `identity.roomName`. `callId` is independently
bound and never substituted for the room. The registrar's complete five-field
job identity must equal the pinned identity before the executor reserves or runs
it. Backend claims/renewals must preserve the same generation, room and exact
human set; grants must also preserve the exact configured target. Existing
backend authorization, dispatch CAS, signed grant, lease, media fence and vcd
checks remain authoritative.

The executor gives every media CLI and `whoami` explicit `--issuer`,
`--client-id`, `--project-id`, `--server` and `--owner-binding` flags. Ambient
`VCCLI_ISSUER` / `VCCLI_CLIENT_ID` / `VCCLI_PROJECT_ID` are not configuration.
The bound CLI path rejects fixture bearers and machine credentials and verifies
its **own regular session** against the same public JWKS/owner before use. Its
regular store and the provider's store must refer to the same existing session
and serialized refresh lock. The launcher must supply this original approved
store access directly; copying/exporting credential files is not this contract.
The Python media adapter also checks the returned owner, exact target and humans.

## One-shot protocol and failures

The request is exactly the 64 lowercase ASCII bytes of SHA256(binding bytes).
The only successful response is `owner-pipe-v1` plus exactly one `SCM_RIGHTS`
anonymous, read-only FIFO descriptor. File/socket/write-end/extra descriptors,
truncated ancillary data, wrong peer or digest, missing binding, oversize/invalid
proof, missing EOF and timeouts fail closed. Every received FD is closed even
when the response is malformed. Owner and bridge-auth pipes cannot be the same
underlying device/inode. Stdio remains sanitized control/logging, never a secret
source. The old environment-only owner FD is rejected at the public executor
entry point; its existing bounded consumer is retained as an internal primitive.

There is one accepted connection and one pipe per sender lifetime. A failed
attempt consumes the slot; no retry, reconnect or successor can reuse it.
Executor start replay cannot start another job or refresh the bridge lease.
Across process restarts, the administrator must enforce fresh slots, no reuse of
the same job/generation and backend fencing: in-memory one-shot state does not
claim durable replay prevention. Cleanup uncertainty still blocks slot release.

## Offline installation and runtime handoff

Follow [INSTALL](../INSTALL.md) and the network-disabled
[checklist](../runbooks/call-voice-newapi-offline.md). Install the frozen Python
environment and build the companion vccli source; no release is implied.
`test_owner_session.py` uses explicitly synthetic public owners, targets, jobs,
participants, JWKS and pipe bytes. Go tests generate synthetic keys only in
memory. Neither constitutes a usable real identity or call.

The administrator's **later separately permitted** supervisor integration uses:

```text
vccli owner-handoff --binding /run/voice/public-binding.json --socket /run/owner-slot/proof.sock --executor-pid <trusted-pid> --executor-uid <trusted-uid>
python executor.py --socket /run/bridge-slot/job.sock --auth-fd <bridge-fd> --owner-binding /run/voice/public-binding.json --owner-socket /run/owner-slot/proof.sock --owner-sender-pid <trusted-pid> --owner-sender-uid <trusted-uid>
```

These commands are interface documentation, not authorization to start either
role. The provider never launches the executor. Provision independently, pin
kernel peer identities, wait for provider readiness, apply only dedicated
per-peer socket ACLs if needed, then permit this executor to connect within the
bounded one-shot window. SDK jobs receive bridge authentication only.

Real missing inputs remain separate: a currently usable **own existing** regular
`vc.user` session and approved `ownerSub`; current public JWKS; confirmed vcd
alias/SFU mapping; authorized call/generation/dispatch/room and two humans.
Access clarification belongs to the existing-access owner; Macro contents only
to the Macro bridge. No fixture substitutes, new accounts, grants or human
security acceptance are created here. Full launcher/FD/isolation/cleanup
acceptance, 60 high matches, OCI/release/deployment, real provider and later call
acceptance remain outside this source delivery.

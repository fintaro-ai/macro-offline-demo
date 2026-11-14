"""Public per-job binding and direct one-shot owner-pipe receipt (Linux).

No login, token export, process launcher or SDK-job credential transfer lives here.
The independently started vccli owner-handoff verifies the regular owner token;
the backend and bound media CLI verify it again at their own trust boundaries.
"""
import array
import asyncio
import base64
from dataclasses import dataclass
import hashlib
import json
import os
import re
import socket
import stat
import struct

from handoff import Identity

ISSUER = "https://auth.servas.ai"
PROJECT = "397905995252106880"
CLIENT = "397905997802309248"
MAX_BINDING = 65536


async def owner_proof(fd):
    """Read a launcher's regular-owner access token from a bounded inherited pipe."""
    if fd < 3 or not stat.S_ISFIFO(os.fstat(fd).st_mode):
        raise ValueError("vcd owner proof requires an inherited pipe")
    reader = asyncio.StreamReader(limit=16384)
    transport, _ = await asyncio.get_running_loop().connect_read_pipe(
        lambda: asyncio.StreamReaderProtocol(reader), os.fdopen(os.dup(fd), "rb", buffering=0))
    try:
        async with asyncio.timeout(3):
            value = b""
            while len(value) <= 16384:
                chunk = await reader.read(min(4096, 16385 - len(value)))
                if not chunk:
                    break
                value += chunk
        if not value or len(value) > 16384:
            raise ValueError("invalid vcd owner proof")
        if not re.fullmatch(rb"[A-Za-z0-9_.-]+\n?", value):
            raise ValueError("invalid vcd owner proof")
        return value.decode("ascii").removesuffix("\n")
    finally:
        transport.close()


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate owner binding field")
        result[key] = value
    return result


def safe_name(value):
    return (isinstance(value, str) and 0 < len(value) <= 256
            and all(33 <= ord(c) <= 126 for c in value))


@dataclass(frozen=True)
class OwnerBinding:
    path: str
    digest: str
    identity: Identity
    owner: str
    target: str
    humans: frozenset
    server: str

    @classmethod
    def load(cls, path):
        if not os.path.isabs(path):
            raise ValueError("absolute public owner binding required")
        fd = os.open(path, os.O_RDONLY | os.O_CLOEXEC | os.O_NOFOLLOW)
        try:
            info = os.fstat(fd)
            if not stat.S_ISREG(info.st_mode) or info.st_mode & 0o022:
                raise ValueError("trusted public owner binding required")
            raw = os.read(fd, MAX_BINDING + 1)
        finally:
            os.close(fd)
        if len(raw) > MAX_BINDING:
            raise ValueError("owner binding too large")
        value = json.loads(raw, object_pairs_hook=unique_object)
        fields = {"version", "issuer", "audience", "projectId", "clientId",
                  "ownerSub", "vcdServer", "target", "humanIdentities", "identity", "jwks"}
        if (not isinstance(value, dict) or set(value) != fields
                or type(value["version"]) is not int or value["version"] != 1
                or value["issuer"] != ISSUER or value["audience"] != PROJECT
                or value["projectId"] != PROJECT or value["clientId"] != CLIENT
                or not safe_name(value["ownerSub"])):
            raise ValueError("invalid owner binding")
        identity = Identity.parse(value["identity"])
        from urllib.parse import urlsplit
        server = urlsplit(value["vcdServer"])
        if (server.scheme != "wss" or not server.hostname or server.username
                or server.password or server.query or server.fragment
                or server.path not in ("", "/") or "\\" in value["vcdServer"]
                or any(c.isspace() or ord(c) < 33 for c in value["vcdServer"])):
            raise ValueError("secure bound vcd server required")
        target = value["target"]
        if not isinstance(target, str):
            raise ValueError("explicit owner target required")
        segments = target.split("/")
        if (len(segments) != 3 or segments[0] != "livekit"
                or any(not re.fullmatch(r"[A-Za-z0-9_-][A-Za-z0-9_.-]{0,255}", s)
                       or s in (".", "..") for s in segments[1:])
                or segments[2] != identity.roomName):
            raise ValueError("explicit owner target mismatch")
        humans = value["humanIdentities"]
        if (not isinstance(humans, list) or len(humans) != 2
                or any(not safe_name(h) or h.startswith("vcd-") for h in humans)
                or len(set(humans)) != 2):
            raise ValueError("two bound human participants required")
        jwks = value["jwks"]
        if (not isinstance(jwks, dict) or set(jwks) != {"keys"}
                or not isinstance(jwks["keys"], list) or not 1 <= len(jwks["keys"]) <= 16):
            raise ValueError("public pinned owner JWKS required")
        for key in jwks["keys"]:
            if (not isinstance(key, dict) or key.get("kty") != "RSA"
                    or not all(isinstance(key.get(k), str) and key[k] for k in ("kid", "n", "e"))
                    or set(key) - {"kty", "kid", "n", "e", "use", "alg", "key_ops",
                                   "x5c", "x5t", "x5t#S256", "x5u"}
                    or key.get("alg", "RS256") != "RS256" or key.get("use", "sig") != "sig"):
                raise ValueError("public RSA owner JWKS required")
            # Public certificate metadata is inert: n/e plus the pinned kid
            # remain the only verification key source; never dereference x5u.
            if ("key_ops" in key and key["key_ops"] != ["verify"]
                    or any(name in key and not isinstance(key[name], str)
                           for name in ("x5t", "x5t#S256", "x5u"))
                    or "x5c" in key and (not isinstance(key["x5c"], list)
                        or any(not isinstance(cert, str) for cert in key["x5c"]))):
                raise ValueError("invalid public owner key metadata")
            try:
                if any(not re.fullmatch(r"[A-Za-z0-9_-]+", key[name]) for name in ("n", "e")):
                    raise ValueError
                n = base64.b64decode(key["n"] + "=" * (-len(key["n"]) % 4), altchars=b"-_", validate=True)
                e = base64.b64decode(key["e"] + "=" * (-len(key["e"]) % 4), altchars=b"-_", validate=True)
                exponent = int.from_bytes(e)
                if (not 256 <= len(n) <= 512 or n[0] == 0 or int.from_bytes(n).bit_length() < 2048
                        or not 1 <= len(e) <= 4
                        or e[0] == 0 or not 3 <= exponent <= 2147483647 or exponent % 2 == 0):
                    raise ValueError
            except (ValueError, IndexError):
                raise ValueError("invalid public owner key") from None
        if len({k["kid"] for k in jwks["keys"]}) != len(jwks["keys"]):
            raise ValueError("ambiguous public owner key")
        return cls(path, hashlib.sha256(raw).hexdigest(), identity, value["ownerSub"],
                   target, frozenset(humans), value["vcdServer"])

    def check_control(self, control):
        if (control.generation != self.identity.generation
                or control.room != self.identity.roomName or control.humans != self.humans):
            raise ValueError("owner call participant binding mismatch")

    def check_grant(self, control, grant):
        self.check_control(control)
        if grant.get("address") != self.target:
            raise ValueError("owner target binding mismatch")

    def cli_flags(self):
        return ("--issuer", ISSUER, "--client-id", CLIENT, "--project-id", PROJECT,
                "--server", self.server, "--owner-binding", self.path)


async def receive_owner_pipe(path, sender_pid, sender_uid, binding, *, forbidden_fds=()):
    from opentelemetry import trace
    with trace.get_tracer("macro.voice").start_as_current_span(
            "voice.owner_pipe.receive", record_exception=False, set_status_on_exception=False) as span:
        try:
            proof = await _receive_owner_pipe(path, sender_pid, sender_uid, binding,
                                              forbidden_fds=forbidden_fds)
            span.set_attribute("voice.owner_pipe.accepted", True)
            return proof
        except BaseException:
            span.set_status(trace.Status(trace.StatusCode.ERROR))
            raise


async def _receive_owner_pipe(path, sender_pid, sender_uid, binding, *, forbidden_fds=()):
    """Receive exactly one anonymous read FD from one explicitly trusted peer.

    SCM_RIGHTS bypasses the SDK entirely. K8s owns trusted PID/UID provenance,
    peer namespace mapping, socket ACLs and process/mount isolation.
    """
    if (not os.path.isabs(path) or len(path.encode()) > 100
            or type(sender_pid) is not int or sender_pid <= 0
            or type(sender_uid) is not int or sender_uid < 0):
        raise ValueError("explicit owner sender peer required")
    peer = socket.socket(socket.AF_UNIX, socket.SOCK_SEQPACKET | socket.SOCK_CLOEXEC)
    peer.setblocking(False)
    loop = asyncio.get_running_loop()
    fds = []
    try:
        async with asyncio.timeout(3):
            await loop.sock_connect(peer, path)
            pid, uid, _ = struct.unpack("3i", peer.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, 12))
            if (pid, uid) != (sender_pid, sender_uid):
                raise ValueError("owner sender peer mismatch")
            await loop.sock_sendall(peer, binding.digest.encode("ascii"))
            ready = loop.create_future()
            loop.add_reader(peer.fileno(), lambda: not ready.done() and ready.set_result(None))
            try:
                await ready
                data, ancillary, flags, _ = peer.recvmsg(64, socket.CMSG_SPACE(64), socket.MSG_CMSG_CLOEXEC)
            finally:
                loop.remove_reader(peer.fileno())
            malformed = False
            for level, kind, raw in ancillary:
                if level != socket.SOL_SOCKET or kind != socket.SCM_RIGHTS:
                    malformed = True
                    continue
                values = array.array("i")
                values.frombytes(raw[:len(raw) - len(raw) % values.itemsize])
                fds.extend(values)
            if (malformed or flags & (socket.MSG_TRUNC | socket.MSG_CTRUNC)
                    or data != b"owner-pipe-v1" or len(fds) != 1):
                raise ValueError("invalid owner pipe handoff")
            fd = fds[0]
            import fcntl
            if (fd < 3 or not stat.S_ISFIFO(os.fstat(fd).st_mode)
                    or fcntl.fcntl(fd, fcntl.F_GETFL) & os.O_ACCMODE != os.O_RDONLY
                    or not os.readlink(f"/proc/self/fd/{fd}").startswith("pipe:[")):
                raise ValueError("anonymous owner read pipe required")
            owner_info = os.fstat(fd)
            for forbidden in forbidden_fds:
                info = os.fstat(forbidden)
                if (info.st_dev, info.st_ino) == (owner_info.st_dev, owner_info.st_ino):
                    raise ValueError("owner and bridge pipes must be independent")
            # Use the existing bounded Consumer, including its mandatory EOF.
            proof = await owner_proof(fd)
            return proof
    finally:
        peer.close()
        for fd in fds:
            os.close(fd)

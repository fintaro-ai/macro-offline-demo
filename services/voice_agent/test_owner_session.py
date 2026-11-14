"""Synthetic offline values only; no regular login or provider request."""
import array
import asyncio
import base64
import json
import os
import socket
from types import SimpleNamespace
from pathlib import Path

import pytest

from handoff import Identity
from owner_session import CLIENT, ISSUER, PROJECT, OwnerBinding, receive_owner_pipe


def synthetic_binding(tmp_path, identity=None):
    identity = identity or Identity("00000000-0000-4000-8000-000000000001",
                                    "00000000-0000-4000-8000-000000000002",
                                    "synthetic-dispatch", "synthetic-room", "macro-voice")
    value = {"version": 1, "issuer": ISSUER, "audience": PROJECT, "projectId": PROJECT,
             "clientId": CLIENT, "ownerSub": "synthetic-owner", "vcdServer": "wss://vcd.example.invalid",
             "target": "livekit/synthetic-alias/" + identity.roomName,
             "humanIdentities": ["synthetic-human-a", "synthetic-human-b"], "identity": identity.body(),
             "jwks": {"keys": [{"kty": "RSA", "kid": "synthetic-public-only",
                 "n": base64.urlsafe_b64encode(b"\x80" + b"\x01" * 255).decode().rstrip("="), "e": "AQAB"}]}}
    path = tmp_path / "public-binding.json"
    path.write_text(json.dumps(value))
    return OwnerBinding.load(str(path))


async def send_synthetic(listener, digest, fds, payload=b"owner-pipe-v1"):
    loop = asyncio.get_running_loop()
    peer, _ = await loop.sock_accept(listener)
    try:
        assert await loop.sock_recv(peer, 128) == digest.encode()
        peer.sendmsg([payload], [(socket.SOL_SOCKET, socket.SCM_RIGHTS, array.array("i", fds))])
    finally:
        peer.close()


@pytest.mark.asyncio
async def test_direct_sender_consumer_eof_and_cleanup(tmp_path):
    binding = synthetic_binding(tmp_path)
    with socket.socket(socket.AF_UNIX, socket.SOCK_SEQPACKET) as listener:
        path = str(tmp_path / "owner.sock")
        listener.bind(path)
        listener.listen(1)
        listener.setblocking(False)
        read, write = os.pipe()
        os.write(write, b"synthetic-owner-proof")
        os.close(write)
        before = set(os.listdir("/proc/self/fd"))
        task = asyncio.create_task(send_synthetic(listener, binding.digest, [read]))
        try:
            assert await receive_owner_pipe(path, os.getpid(), os.getuid(), binding) == "synthetic-owner-proof"
            await task
            assert set(os.listdir("/proc/self/fd")) == before
        finally:
            os.close(read)


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", ["file", "write-end", "socket", "two-fds", "bad-payload"])
async def test_rejects_unapproved_descriptor_and_cleans_up(tmp_path, kind):
    binding = synthetic_binding(tmp_path)
    with socket.socket(socket.AF_UNIX, socket.SOCK_SEQPACKET) as listener:
        path = str(tmp_path / "owner.sock")
        listener.bind(path)
        listener.listen(1)
        listener.setblocking(False)
        read, write = os.pipe()
        file = (tmp_path / "not-proof").open("wb")
        extra = socket.socket(socket.AF_UNIX)
        fds = {"file": [file.fileno()], "write-end": [write], "socket": [extra.fileno()],
               "two-fds": [read, read], "bad-payload": [read]}[kind]
        before = set(os.listdir("/proc/self/fd"))
        task = asyncio.create_task(send_synthetic(listener, binding.digest, fds,
                                  b"wrong" if kind == "bad-payload" else b"owner-pipe-v1"))
        try:
            with pytest.raises(ValueError):
                await receive_owner_pipe(path, os.getpid(), os.getuid(), binding)
            await task
            assert set(os.listdir("/proc/self/fd")) == before
        finally:
            os.close(read)
            os.close(write)
            file.close()
            extra.close()


@pytest.mark.asyncio
@pytest.mark.parametrize("which", ["pid", "uid"])
async def test_wrong_sender_peer_denied_before_request(tmp_path, which):
    binding = synthetic_binding(tmp_path)
    with socket.socket(socket.AF_UNIX, socket.SOCK_SEQPACKET) as listener:
        path = str(tmp_path / "owner.sock")
        listener.bind(path)
        listener.listen(1)
        listener.setblocking(False)
        with pytest.raises(ValueError, match="peer mismatch"):
            await receive_owner_pipe(path, os.getpid() + (which == "pid"),
                                     os.getuid() + (which == "uid"), binding)
        peer, _ = await asyncio.get_running_loop().sock_accept(listener)
        try:
            assert await asyncio.get_running_loop().sock_recv(peer, 128) == b""
        finally:
            peer.close()


@pytest.mark.asyncio
@pytest.mark.parametrize("value", [b"", b"\n", b"x y", b"x" * 16385])
async def test_owner_consumer_length_and_syntax(value):
    from vccli_media import owner_proof
    read, write = os.pipe()
    os.set_blocking(write, False)
    async def producer():
        try:
            position = 0
            while position < len(value):
                try:
                    position += os.write(write, value[position:])
                except BlockingIOError:
                    await asyncio.sleep(.001)
        finally:
            os.close(write)
    task = asyncio.create_task(producer())
    try:
        with pytest.raises(ValueError):
            await owner_proof(read)
        await task
    finally:
        os.close(read)


@pytest.mark.asyncio
async def test_owner_consumer_requires_eof_and_bounds_timeout():
    from vccli_media import owner_proof
    read, write = os.pipe()
    os.write(write, b"synthetic-open-writer")
    started = asyncio.get_running_loop().time()
    try:
        with pytest.raises(TimeoutError):
            await owner_proof(read)
        assert 2.8 < asyncio.get_running_loop().time() - started < 4
    finally:
        os.close(read)
        os.close(write)


@pytest.mark.parametrize("field,value", [("ownerSub", ""), ("audience", "other"),
    ("projectId", "other"), ("issuer", "https://other.invalid"), ("clientId", "other"),
    ("target", "livekit/guessed/wrong-room"), ("target", "livekit/../synthetic-room"),
    ("humanIdentities", []), ("humanIdentities", ["same", "same"]),
    ("vcdServer", "ws://vcd.example.invalid"), ("version", True), ("unknown", "field")])
def test_missing_or_wrong_binding_closed(tmp_path, field, value):
    binding = synthetic_binding(tmp_path)
    raw = json.loads(open(binding.path).read())
    raw[field] = value
    open(binding.path, "w").write(json.dumps(raw))
    with pytest.raises(ValueError):
        OwnerBinding.load(binding.path)


def test_public_key_metadata_preserves_same_binding_key_without_fetch(tmp_path, monkeypatch):
    binding = synthetic_binding(tmp_path)
    raw = json.loads(Path(binding.path).read_text())
    raw["jwks"]["keys"][0].update({"key_ops": ["verify"], "x5c": ["c3ludGhldGljLWNlcnQ="],
        "x5t": "synthetic-public-thumbprint", "x5t#S256": "synthetic-public-thumbprint-256",
        "x5u": "https://example.invalid/synthetic-public-cert"})
    def never_fetch(*args, **kwargs):
        pytest.fail("public key metadata must never trigger network access")
    monkeypatch.setattr(socket, "socket", never_fetch)
    Path(binding.path).write_text(json.dumps(raw))
    updated = OwnerBinding.load(binding.path)
    assert updated.owner == binding.owner and updated.identity == binding.identity
    assert updated.digest != binding.digest


@pytest.mark.parametrize("field,value", [("key_ops", ["sign"]), ("key_ops", []),
    ("key_ops", ["verify", "sign"]), ("key_ops", None), ("x5c", "not-a-list"),
    ("x5c", [1]), ("x5u", 1), ("x5t", []), ("x5t#S256", False),
    ("d", "synthetic-private-parameter-not-permitted"), ("unknown", "not-public-schema")])
def test_private_or_conflicting_key_metadata_rejected(tmp_path, field, value):
    binding = synthetic_binding(tmp_path)
    raw = json.loads(Path(binding.path).read_text())
    raw["jwks"]["keys"][0][field] = value
    Path(binding.path).write_text(json.dumps(raw))
    with pytest.raises(ValueError):
        OwnerBinding.load(binding.path)


def test_exact_call_room_humans_and_target(tmp_path):
    binding = synthetic_binding(tmp_path)
    control = SimpleNamespace(generation=binding.identity.generation, room=binding.identity.roomName,
                              humans=binding.humans)
    binding.check_grant(control, {"address": binding.target})
    for key, value in (("generation", "other"), ("room", "other"), ("humans", frozenset({"other"}))):
        invalid = SimpleNamespace(**(vars(control) | {key: value}))
        with pytest.raises(ValueError):
            binding.check_grant(invalid, {"address": binding.target})
    with pytest.raises(ValueError):
        binding.check_grant(control, {"address": "livekit/other/" + control.room})


@pytest.mark.asyncio
async def test_executor_denies_wrong_bound_job_before_run(tmp_path):
    import aiohttp
    from aiohttp import web
    from executor import Executor
    binding = synthetic_binding(tmp_path)
    async def never(ctx):
        pytest.fail("wrong owner job executed")
    executor = Executor("synthetic-bridge-auth", never, binding, "synthetic-proof")
    runner = web.AppRunner(executor.application(), access_log=None)
    await runner.setup()
    path = str(tmp_path / "job.sock")
    await web.UnixSite(runner, path).start()
    try:
        async with aiohttp.ClientSession(connector=aiohttp.UnixConnector(path=path)) as client:
            for field in binding.identity.body():
                wrong = binding.identity.body() | {field: "00000000-0000-4000-8000-000000000099"}
                async with client.post("http://localhost/job", json=wrong,
                    headers={"Authorization": "Bearer synthetic-bridge-auth", "X-Voice-Sequence": "1"}) as response:
                    assert response.status == 400
                assert executor.execution is None
    finally:
        await executor.close()
        await runner.cleanup()
    assert executor.owner_token is None


@pytest.mark.asyncio
async def test_real_go_sender_python_consumer_and_bound_executor(tmp_path):
    """Cross-language transport only: the Go helper never opens an auth store."""
    from executor import Executor
    binary = os.environ.get("VOICE_OWNER_SENDER_TEST_BIN")
    if not binary:
        pytest.skip("build companion internal/owner Go test binary for cross-language transport")
    assert Path(binary).is_absolute() and Path(binary).is_file()
    tmp_path.chmod(0o700)
    binding = synthetic_binding(tmp_path)
    path = str(tmp_path / "go-owner.sock")
    process = await asyncio.create_subprocess_exec(binary, "-test.run=^TestOfflinePythonSender$", "-test.v",
        env={"VCCLI_OFFLINE_OWNER_SENDER": "1", "VCCLI_OFFLINE_OWNER_BINDING": binding.path,
             "VCCLI_OFFLINE_OWNER_SOCKET": path, "VCCLI_OFFLINE_EXECUTOR_PID": str(os.getpid()),
             "VCCLI_OFFLINE_EXECUTOR_UID": str(os.getuid())},
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
    try:
        async with asyncio.timeout(5):
            for _ in range(5):
                line = await process.stdout.readline()
                if line == b"voice owner provider ready\n":
                    break
                assert line, "Go sender exited before readiness"
            else:
                pytest.fail("Go sender did not report readiness")
            proof = await receive_owner_pipe(path, process.pid, os.getuid(), binding)
            assert proof == "synthetic-offline-owner-proof-not-a-credential"
            stdout, stderr = await process.communicate()
            assert process.returncode == 0 and not stderr
            assert proof.encode() not in stdout
            assert not os.path.exists(path)
        calls = []
        async def run(context):
            calls.append(context.job.dispatch_id)
            assert context.owner_token == proof
            context.owner_token = None
            context.cleanup_confirmed = True
        executor = Executor("synthetic-bridge", run, binding, proof)
        async def read():
            return json.dumps(binding.identity.body()).encode()
        request = SimpleNamespace(headers={"Authorization": "Bearer synthetic-bridge", "X-Voice-Sequence": "1"},
                                  read=read, match_info={"operation": "job"})
        await executor.handle(request)
        await executor.execution
        await executor.handle(request)  # start replay is terminal receipt only
        assert calls == [binding.identity.dispatchId]
        assert executor.owner_token is None and executor.context.owner_token is None
        await executor.close()
    finally:
        if process.returncode is None:
            process.terminate()
        await process.wait()

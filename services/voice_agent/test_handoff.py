"""Offline Unix-socket boundary and independently launched public executor checks."""
import asyncio
import json
import os
from pathlib import Path
import sys
from types import SimpleNamespace

import aiohttp
from aiohttp import web
import pytest

from executor import Executor
from handoff import BridgeClient, Identity, LEASE_SECONDS, read_auth

IDENTITY = Identity("00000000-0000-0000-0000-000000000001",
                    "00000000-0000-0000-0000-000000000002", "dispatch", "room", "macro-voice")
AUTH = "synthetic_handoff_authentication_0000"


@pytest.fixture
async def slot(tmp_path):
    started = asyncio.Event()
    finished = asyncio.Event()
    calls = []

    async def run(ctx):
        calls.append(ctx)
        started.set()
        await ctx.bridge_lost.wait()
        ctx.cleanup_confirmed = True
        finished.set()

    executor = Executor(AUTH, run)
    runner = web.AppRunner(executor.application(), access_log=None)
    await runner.setup()
    path = str(tmp_path / "job.sock")
    await web.UnixSite(runner, path).start()
    http = aiohttp.ClientSession(connector=aiohttp.UnixConnector(path=path))
    yield SimpleNamespace(executor=executor, http=http, path=path,
                          calls=calls, started=started, finished=finished)
    await executor.close()
    await http.close()
    await runner.cleanup()


async def post(slot, operation="job", identity=None, sequence=1, auth=AUTH):
    return await slot.http.post("http://localhost/" + operation,
                                json=IDENTITY.body() if identity is None else identity,
                                headers={"Authorization": "Bearer " + auth,
                                         "X-Voice-Sequence": str(sequence)})


@pytest.mark.asyncio
async def test_auth_denied_before_body_processing(slot):
    async with slot.http.post("http://localhost/job", data=b"not-json",
                              headers={"Authorization": "Bearer invalid"}) as response:
        assert response.status == 401
    assert slot.executor.identity is None and not slot.calls


@pytest.mark.asyncio
@pytest.mark.parametrize("change", [
    {"token": "synthetic"}, {"ownerToken": "synthetic"}, {"url": "http://elsewhere"},
    {"apiSecret": "synthetic"}, {"roomName": ""}, {"agentName": "other"},
    {"generation": "../bad"}, {"callId": "../bad"}, {"dispatchId": "x\nheader"},
])
async def test_payload_rejects_credentials_and_invalid_identity(slot, change):
    async with await post(slot, identity=IDENTITY.body() | change) as response:
        assert response.status == 400
    assert not slot.calls


@pytest.mark.asyncio
async def test_size_limit_and_missing_field_fail_before_execution(slot):
    async with slot.http.post("http://localhost/job", data=b"x" * 2049,
                              headers={"Authorization": "Bearer " + AUTH}) as response:
        assert response.status == 413
    identity = IDENTITY.body()
    del identity["roomName"]
    async with await post(slot, identity=identity) as response:
        assert response.status == 400
    assert not slot.calls


@pytest.mark.asyncio
async def test_duplicate_concurrent_start_is_one_execution_without_lease_renewal(slot):
    responses = await asyncio.gather(*(post(slot) for _ in range(8)))
    try:
        assert all(response.status == 200 for response in responses)
        await slot.started.wait()
        deadline = slot.executor.deadline
        async with await post(slot) as response:
            assert (await response.json())["sequence"] == 1
        assert slot.executor.deadline == deadline and len(slot.calls) == 1
    finally:
        for response in responses:
            response.release()


@pytest.mark.asyncio
@pytest.mark.parametrize("field,value", [
    ("callId", "00000000-0000-0000-0000-000000000003"),
    ("generation", "00000000-0000-0000-0000-000000000003"),
    ("dispatchId", "other-dispatch"), ("roomName", "other-room"),
])
async def test_all_receipts_lease_and_revoke_require_exact_identity(slot, field, value):
    async with await post(slot) as response:
        assert response.status == 200
    deadline = slot.executor.deadline
    for operation in ("job", "lease", "revoke"):
        async with await post(slot, operation, IDENTITY.body() | {field: value}, sequence=2) as response:
            assert response.status == 409
    assert slot.executor.deadline == deadline and slot.executor.state == "running"


@pytest.mark.asyncio
async def test_monotone_lease_replay_and_terminal_cannot_reanimate(slot):
    client = BridgeClient(slot.path, AUTH, IDENTITY)
    try:
        assert await client.request("job") == "running"
        assert await client.request("lease") == "running"
        deadline = slot.executor.deadline
        async with await post(slot, "lease", sequence=2) as response:
            assert response.status == 409
        assert slot.executor.deadline == deadline
        assert await client.request("revoke") == "revoking"
        await slot.executor.terminal.wait()
        assert await client.request("lease") == "stopped"
        async with await post(slot) as response:
            assert (await response.json())["state"] == "stopped"
        assert len(slot.calls) == 1 and slot.executor.deadline == deadline
    finally:
        await client.aclose()


@pytest.mark.asyncio
async def test_delayed_heartbeat_cannot_revive_expired_lease(slot):
    async with await post(slot) as response:
        assert response.status == 200
    await slot.started.wait()
    slot.executor.deadline = asyncio.get_running_loop().time() - 1
    async with await post(slot, "lease", sequence=2) as response:
        assert (await response.json())["state"] == "revoking"
    await slot.executor.terminal.wait()
    assert slot.executor.state == "stopped" and slot.finished.is_set()


@pytest.mark.asyncio
async def test_link_loss_expires_monotonic_lease_and_fences_execution(slot):
    client = BridgeClient(slot.path, AUTH, IDENTITY)
    await client.request("job")
    await client.aclose()
    await asyncio.wait_for(slot.finished.wait(), LEASE_SECONDS + 1)
    await slot.executor.terminal.wait()
    assert slot.executor.state == "stopped" and len(slot.calls) == 1


@pytest.mark.asyncio
async def test_uncertain_cleanup_permanently_blocks_slot(slot):
    async def unsafe(ctx):
        await ctx.bridge_lost.wait()
        ctx.cleanup_confirmed = False
    slot.executor.run = unsafe
    async with await post(slot) as response:
        assert response.status == 200
    async with await post(slot, "revoke", sequence=2) as response:
        assert response.status == 200
    await slot.executor.terminal.wait()
    async with await post(slot) as response:
        assert (await response.json())["state"] == "unsafe"
    async with await post(slot, identity=IDENTITY.body() | {"dispatchId": "new"}) as response:
        assert response.status == 409


@pytest.mark.asyncio
@pytest.mark.parametrize("field,value", [("sequence", 999), ("state", "successful"),
                                          ("identity", IDENTITY.body() | {"roomName": "wrong"})])
async def test_client_rejects_uncorrelated_receipt(tmp_path, field, value):
    async def wrong(request):
        return web.json_response({"identity": IDENTITY.body(), "sequence": 1,
                                  "state": "running"} | {field: value})
    app = web.Application()
    app.router.add_post("/job", wrong)
    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    path = str(tmp_path / "wrong.sock")
    await web.UnixSite(runner, path).start()
    client = BridgeClient(path, AUTH, IDENTITY)
    try:
        with pytest.raises(RuntimeError, match="receipt"):
            await client.request("job")
    finally:
        await client.aclose()
        await runner.cleanup()


@pytest.mark.asyncio
async def test_auth_pipe_is_distinct_bounded_and_not_a_file(tmp_path):
    path = tmp_path / "fixture"
    path.write_bytes(AUTH.encode())
    with path.open("rb") as file:
        with pytest.raises(ValueError):
            await read_auth(file.fileno())
    for value in (b"short", b"x" * 257, b"x" * 31 + b"\n"):
        read, write = os.pipe()
        os.write(write, value)
        os.close(write)
        with pytest.raises(ValueError):
            await read_auth(read)


@pytest.mark.asyncio
async def test_actual_public_keyless_process_closes_unlisted_fds_and_never_registers(tmp_path):
    import socket
    from test_owner_session import synthetic_binding, send_synthetic
    binding = synthetic_binding(tmp_path, IDENTITY)
    owner_path = str(tmp_path / "owner.sock")
    owner_listener = socket.socket(socket.AF_UNIX, socket.SOCK_SEQPACKET)
    owner_listener.bind(owner_path)
    owner_listener.listen(1)
    owner_listener.setblocking(False)
    # This parent has no signing credentials, and does not launch an SDK worker.
    assert not any(name in os.environ for name in ("LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"))
    auth_read, auth_write = os.pipe()
    owner_read, owner_write = os.pipe()
    other_read, other_write = os.pipe()
    other_inode = os.fstat(other_read).st_ino
    os.write(auth_write, AUTH.encode())
    os.close(auth_write)
    os.write(owner_write, b"synthetic-owner-proof")
    os.close(owner_write)
    path = str(tmp_path / "real.sock")
    env = {"PATH": "/usr/bin:/bin", "VOICE_LOCAL_TEST_ONLY": "1",
           "VOICE_NEWAPI_BASE_URL": "http://127.0.0.1:1/v1", "VOICE_NEWAPI_KEY": "synthetic",
           "VOICE_NEWAPI_MODEL": "synthetic", "VOICE_CONTROL_URL": "http://127.0.0.1:1",
           "VOICE_CONTROL_SECRET": "synthetic"}
    # Public CLI runs real Config/Controller/Voice lifecycle; backend is absent,
    # so claim fails before media/provider allocation. No successful job is claimed.
    process = await asyncio.create_subprocess_exec(
        sys.executable, str(Path(__file__).with_name("executor.py")),
        "--socket", path, "--auth-fd", str(auth_read),
        "--owner-socket", owner_path, "--owner-binding", binding.path,
        "--owner-sender-pid", str(os.getpid()), "--owner-sender-uid", str(os.getuid()), env=env,
        pass_fds=(auth_read, other_read),
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
    sender = asyncio.create_task(send_synthetic(owner_listener, binding.digest, [owner_read]))
    for fd in (auth_read, other_read, other_write):
        os.close(fd)
    try:
        assert await asyncio.wait_for(process.stdout.readline(), 30) == b"voice executor ready\n"
        await sender
        os.close(owner_read)
        owner_read = -1
        for fd in Path(f"/proc/{process.pid}/fd").iterdir():
            try:
                assert fd.stat().st_ino != other_inode
            except FileNotFoundError:
                pass
        environ = Path(f"/proc/{process.pid}/environ").read_bytes()
        assert b"LIVEKIT_API_KEY=" not in environ and b"LIVEKIT_API_SECRET=" not in environ
        client = BridgeClient(path, AUTH, IDENTITY)
        try:
            assert await client.request("job") == "running"
            assert await asyncio.wait_for(process.stdout.readline(), 10) == b"voice executor terminal stopped\n"
            assert await client.request("lease") == "stopped"
            assert await client.request("revoke") == "stopped"
        finally:
            await client.aclose()
    finally:
        owner_listener.close()
        if owner_read >= 0:
            os.close(owner_read)
        sender.cancel()
        await asyncio.gather(sender, return_exceptions=True)
        process.terminate()
        stdout, stderr = await asyncio.wait_for(process.communicate(), 10)
        assert b"synthetic-owner-proof" not in stdout + stderr
        assert AUTH.encode() not in stdout + stderr
        assert b"Connecting to" not in stdout + stderr
    assert process.returncode == 0


@pytest.mark.asyncio
@pytest.mark.parametrize("name", ["LIVEKIT_API_KEY", "LIVEKIT_API_SECRET", "LIVEKIT_WORKER_TOKEN"])
async def test_signing_env_rejected_before_sdk_import(name):
    code = ("import sys\ntry:\n import executor\nexcept ValueError:\n"
            " assert 'livekit.agents' not in sys.modules\n sys.exit(7)\nraise AssertionError('accepted')")
    process = await asyncio.create_subprocess_exec(sys.executable, "-c", code,
        cwd=Path(__file__).parent, env={"PATH": "/usr/bin:/bin", name: "synthetic"},
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
    stdout, stderr = await process.communicate()
    assert process.returncode == 7 and not stdout and not stderr


def test_keyless_worker_import_has_no_registration_server():
    import worker
    assert not hasattr(worker, "server") and not hasattr(worker, "AgentServer")


def test_public_sdk_setup_consumes_explicit_dupfd_transfer():
    from backend_registrar import BridgeSetup, build_server
    from multiprocessing.reduction import DupFd
    read, write = os.pipe()
    try:
        setup = BridgeSetup("/tmp/synthetic-slot.sock", DupFd(read))
        server = build_server(setup_fnc=setup)
        assert server.setup_fnc is setup
        from livekit.agents import JobProcess, JobExecutorType
        process = JobProcess(executor_type=JobExecutorType.PROCESS,
                             user_arguments=None, http_proxy=None)
        server.setup_fnc(process)
        transferred = process.userdata["voice_handoff"]["auth_fd"]
        os.write(write, AUTH.encode())
        os.close(write)
        write = -1
        assert os.read(transferred, 256) == AUTH.encode()
        os.close(transferred)
    finally:
        os.close(read)
        if write >= 0:
            os.close(write)


@pytest.mark.asyncio
async def test_actual_bridge_uses_sdk_userdata_fd_and_observes_final_receipt(slot):
    from backend_registrar import bridge
    finish = asyncio.Event()

    async def run(ctx):
        slot.started.set()
        await finish.wait()
        ctx.cleanup_confirmed = True
    slot.executor.run = run
    read, write = os.pipe()
    os.write(write, AUTH.encode())
    os.close(write)
    shutdowns = []
    callbacks = []
    ctx = SimpleNamespace(job=SimpleNamespace(metadata=json.dumps({
        "callId": IDENTITY.callId, "generation": IDENTITY.generation,
        "ignoredProviderCredential": "must-not-cross-boundary"}),
        dispatch_id=IDENTITY.dispatchId, room=SimpleNamespace(name=IDENTITY.roomName)),
        proc=SimpleNamespace(userdata={"voice_handoff": {"socket": slot.path, "auth_fd": read}}),
        add_shutdown_callback=callbacks.append, shutdown=lambda **kwargs: shutdowns.append(kwargs))
    task = asyncio.create_task(bridge(ctx))
    await slot.started.wait()
    finish.set()
    await asyncio.wait_for(task, 2)
    assert slot.executor.identity == IDENTITY and slot.executor.state == "stopped"
    assert shutdowns == [{"reason": "voice handoff stopped"}]
    assert len(callbacks) == 1 and slot.executor.sequence >= 3


@pytest.mark.asyncio
async def test_registrar_capacity_is_permanently_one_job(monkeypatch):
    import backend_registrar
    monkeypatch.setattr(backend_registrar, "_reserved", False)
    decisions = []
    class Request:
        agent_name = IDENTITY.agentName
        job = SimpleNamespace(metadata=json.dumps({"callId": IDENTITY.callId,
              "generation": IDENTITY.generation}), dispatch_id=IDENTITY.dispatchId,
              room=SimpleNamespace(name=IDENTITY.roomName))
        async def accept(self, **kwargs):
            decisions.append("accept")
        async def reject(self, **kwargs):
            decisions.append("reject")
    await asyncio.gather(*(backend_registrar.on_request(Request()) for _ in range(3)))
    assert decisions == ["accept", "reject", "reject"]


def test_startup_logging_filters_future_handlers_and_extra_before_first_job():
    import io
    import logging
    import backend_registrar
    output = io.StringIO()
    class AllFields(logging.Formatter):
        def format(self, record):
            return str(record.__dict__)
    handler = logging.StreamHandler(output)
    handler.setFormatter(AllFields())
    logger = logging.getLogger("livekit.synthetic.registration")
    previous = logger.handlers, logger.propagate, logger.level
    logger.handlers, logger.propagate, logger.level = [handler], False, logging.ERROR
    try:
        try:
            raise RuntimeError("PRIVATE_JOB_JWT")
        except RuntimeError:
            logger.error("PRIVATE_SIGNING_KEY", exc_info=True,
                         extra={"registrationToken": "PRIVATE_REGISTRATION_TOKEN"})
        assert "voice SDK diagnostic category=%s cause=%s" in output.getvalue()
        assert "runtime" in output.getvalue()
        assert "PRIVATE" not in output.getvalue()
    finally:
        logger.handlers, logger.propagate, logger.level = previous
        handler.close()


def test_revoke_synchronously_fences_before_receipt():
    from executor import ExecutionContext
    context = ExecutionContext(IDENTITY)
    fenced = []
    context.add_revoke_callback(lambda: fenced.append(True))
    context.revoke()
    assert fenced == [True] and context.bridge_lost.is_set()


@pytest.mark.parametrize("value", [None, {}, "00-" + "0" * 32 + "-" + "1" * 16 + "-01",
                                    "00-" + "1" * 32 + "-" + "0" * 16 + "-01", "secret"])
def test_trace_header_drops_invalid_or_nontrace_metadata(value):
    from handoff import trace_headers
    assert trace_headers({"traceparent": value, "Authorization": "secret"}) == {}


@pytest.mark.asyncio
async def test_local_trace_continues_across_registrar_http_executor_and_worker(slot, monkeypatch):
    import worker
    from backend_registrar import bridge
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export import SimpleSpanProcessor
    from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    monkeypatch.setattr(worker.trace, "get_tracer", lambda name: provider.get_tracer(name))
    async def controlled_admission(ctx):
        ctx.cleanup_confirmed = True
    monkeypatch.setattr(worker, "run_voice", controlled_admission)
    slot.executor.run = worker.entrypoint
    read, write = os.pipe()
    os.write(write, AUTH.encode())
    os.close(write)
    parent_id = "1" * 32
    metadata = IDENTITY.body() | {"traceparent": "00-" + parent_id + "-" + "2" * 16 + "-01"}
    ctx = SimpleNamespace(job=SimpleNamespace(metadata=json.dumps(metadata),
        dispatch_id=IDENTITY.dispatchId, room=SimpleNamespace(name=IDENTITY.roomName)),
        proc=SimpleNamespace(userdata={"voice_handoff": {"socket": slot.path, "auth_fd": read}}),
        add_shutdown_callback=lambda callback: None, shutdown=lambda **kwargs: None)
    try:
        await asyncio.wait_for(bridge(ctx), 2)
        spans = {span.name: span for span in exporter.get_finished_spans()}
        for name in ("voice.registrar", "voice.handoff.job", "voice.executor", "voice.worker"):
            assert spans[name].context.trace_id == int(parent_id, 16)
        assert spans["voice.handoff.job"].parent.span_id == spans["voice.registrar"].context.span_id
        assert spans["voice.executor"].parent.span_id == spans["voice.handoff.job"].context.span_id
        assert spans["voice.worker"].parent.span_id == spans["voice.executor"].context.span_id
    finally:
        provider.shutdown()


@pytest.mark.asyncio
async def test_revoked_before_worker_start_never_claims_or_opens_provider(monkeypatch):
    import worker
    from executor import ExecutionContext
    operations = []
    class Controller:
        def __init__(self, *args):
            pass
        async def request(self, operation, *args):
            operations.append(operation)
            raise AssertionError("revoked job requested backend admission")
        async def grant(self, control):
            raise AssertionError("revoked job requested grant")
        async def aclose(self):
            pass
    monkeypatch.setattr(worker, "Controller", Controller)
    monkeypatch.setattr(worker.Config, "from_env", lambda: SimpleNamespace(max_seconds=600))
    context = ExecutionContext(IDENTITY)
    context.revoke()
    with pytest.raises(RuntimeError, match="inactive"):
        await worker.entrypoint(context)
    assert operations == [] and context.cleanup_confirmed


def sdk_setup_child(setup, receipt):
    from livekit.agents import JobProcess, JobExecutorType
    process = JobProcess(executor_type=JobExecutorType.PROCESS,
                         user_arguments=None, http_proxy=None)
    setup(process)
    settings = process.userdata["voice_handoff"]
    value = asyncio.run(read_auth(settings["auth_fd"]))
    receipt.send(value == AUTH and settings["socket"] == "/tmp/synthetic-slot.sock")
    receipt.close()


def test_public_setup_dupfd_reaches_real_spawned_sdk_job_process():
    import multiprocessing as mp
    from multiprocessing.reduction import DupFd
    from backend_registrar import BridgeSetup
    context = mp.get_context("spawn")
    read, write = os.pipe()
    receive, send = context.Pipe(duplex=False)
    setup = BridgeSetup("/tmp/synthetic-slot.sock", DupFd(read))
    process = context.Process(target=sdk_setup_child, args=(setup, send))
    os.write(write, AUTH.encode())
    os.close(write)
    os.close(read)
    try:
        process.start()
        send.close()
        assert receive.poll(30), "SDK setup child did not return its scalar receipt"
        assert receive.recv() is True
        process.join(10)
        assert process.exitcode == 0
    finally:
        if process.is_alive():
            process.kill()
            process.join()
        receive.close()
        send.close()

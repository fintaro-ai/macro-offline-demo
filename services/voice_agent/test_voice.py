import asyncio
import logging
import time
import tempfile

import aiohttp
from aiohttp import web
from types import SimpleNamespace
import pytest
from livekit import rtc
from audio import eligible
from config import Config
from control import Control
from worker import APIConnectOptions, PrivateSDKLogs, ProviderHTTP, ProviderModel, Voice, metadata


def test_config_rejects_ambient_cloud(monkeypatch):
    for key in ("VOICE_NEWAPI_BASE_URL", "VOICE_NEWAPI_KEY", "VOICE_NEWAPI_MODEL", "VOICE_CONTROL_SECRET", "VOICE_CONTROL_URL"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv("OPENAI_API_KEY", "ambient-test")
    with pytest.raises(ValueError):
        Config.from_env()


def test_explicit_local_mode_rejects_remote_mock(monkeypatch):
    for key,value in {"VOICE_LOCAL_TEST_ONLY":"1","VOICE_NEWAPI_BASE_URL":"https://example.invalid/v1", "VOICE_NEWAPI_KEY":"test", "VOICE_NEWAPI_MODEL":"test", "VOICE_CONTROL_SECRET":"test", "VOICE_CONTROL_URL":"http://127.0.0.1"}.items():
        monkeypatch.setenv(key,value)
    with pytest.raises(ValueError):
        Config.from_env()


def test_microphone_authority_is_identity_and_kind_not_display_name():
    human=SimpleNamespace(identity="human-a",kind=rtc.ParticipantKind.PARTICIPANT_KIND_STANDARD,name="KI",attributes={"macro.voice.role":"speaking"})
    track=SimpleNamespace(kind=rtc.TrackKind.KIND_AUDIO,source=rtc.TrackSource.SOURCE_MICROPHONE)
    assert eligible(human,track,{"human-a"})
    assert not eligible(human,track,{"human-b"})
    human.kind=rtc.ParticipantKind.PARTICIPANT_KIND_AGENT
    assert not eligible(human,track,{"human-a"})
    human.kind=rtc.ParticipantKind.PARTICIPANT_KIND_STANDARD
    track.source=rtc.TrackSource.SOURCE_SCREENSHARE_AUDIO
    assert not eligible(human,track,{"human-a"})


def test_raw_sdk_events_and_exceptions_are_removed():
    record=logging.LogRecord("livekit.plugins.openai",logging.ERROR,"test",1,"raw private message",(),(ValueError,ValueError("private"),None))
    record.__dict__["lk.pii.event"]={"audio":"private"}
    assert PrivateSDKLogs().filter(record)
    assert record.getMessage()=="voice SDK diagnostic category=sdk cause=invalid_value"
    assert PrivateSDKLogs().filter(record)
    assert record.getMessage()=="voice SDK diagnostic category=sdk cause=invalid_value"
    assert record.exc_info is None
    assert "lk.pii.event" not in record.__dict__


def test_dispatch_requires_valid_identifiers():
    with pytest.raises((ValueError,KeyError)):
        metadata('{"callId":"../../room", "generation":"arbitrary"}')

@pytest.mark.asyncio
@pytest.mark.parametrize("stall", ["connect", "provider"])
async def test_lease_watchdog_cancels_stalled_startup(monkeypatch, stall):
    import asyncio
    import time
    import worker
    generation="00000000-0000-0000-0000-000000000002"
    entered=asyncio.Event()
    cancelled=asyncio.Event()
    closed=asyncio.Event()
    blocked=asyncio.Event()

    class FakeController:
        def __init__(self,*args): pass
        async def request(self,op,*args):
            if op == "heartbeat" and entered.is_set():
                await blocked.wait()
            return Control(generation,1,"running",False,"vcd-" + "0" * 64 + "-00000000-0000-4000-8000-000000000002","room",time.time()+10,0.05,frozenset({"human"}),10)
        async def grant(self, control): return {}
        async def aclose(self): pass

    class FakeVoice(worker.Voice):
        async def apply(self,control,authorize=None,epoch=None):
            if authorize:
                await authorize()
            if stall in ("provider", "connect"):
                entered.set()
                try: await blocked.wait()
                finally: cancelled.set()
        async def aclose(self):
            closed.set()
            return True

    class Context:
        room=SimpleNamespace(on=lambda event: lambda callback: callback,remote_participants={"human":SimpleNamespace(identity="human",kind=rtc.ParticipantKind.PARTICIPANT_KIND_STANDARD)})
        job=SimpleNamespace(metadata='{"callId":"00000000-0000-0000-0000-000000000001","generation":"00000000-0000-0000-0000-000000000002"}',room=SimpleNamespace(name="room"),dispatch_id="dispatch")
        def add_shutdown_callback(self,fn): self.callback=fn
        async def connect(self,**kwargs):
            if stall=="connect":
                entered.set()
                try: await blocked.wait()
                finally: cancelled.set()
        def shutdown(self,**kwargs): self.stopped=True

    monkeypatch.setattr(worker,"CLEANUP_MARGIN",0.01)
    monkeypatch.setattr(worker.Config,"from_env",lambda:SimpleNamespace(max_seconds=600))
    monkeypatch.setattr(worker,"Controller",FakeController)
    monkeypatch.setattr(worker,"Voice",FakeVoice)
    ctx=Context()
    await asyncio.wait_for(worker.entrypoint(ctx),1)
    assert entered.is_set() and cancelled.is_set() and closed.is_set() and ctx.stopped


@pytest.mark.asyncio
async def test_admission_failure_never_connects_or_opens_provider(monkeypatch):
    import worker
    events=[]
    class Denied:
        def __init__(self,*args): pass
        async def request(self,*args): raise RuntimeError("denied")
        async def grant(self, control): return {}
        async def aclose(self): events.append("closed")
    class Voice(worker.Voice):
        async def apply(self,*args): events.append("provider")
        async def aclose(self): return True
    class Context:
        room=SimpleNamespace(on=lambda event: lambda callback: callback,remote_participants={"human":SimpleNamespace(identity="human",kind=rtc.ParticipantKind.PARTICIPANT_KIND_STANDARD)})
        job=SimpleNamespace(metadata='{"callId":"00000000-0000-0000-0000-000000000001","generation":"00000000-0000-0000-0000-000000000002"}',dispatch_id="dispatch")
        def add_shutdown_callback(self,fn): pass
        async def connect(self,**kwargs): events.append("connect")
        def shutdown(self,**kwargs): pass
    monkeypatch.setattr(worker,"CLEANUP_MARGIN",0.01)
    monkeypatch.setattr(worker.Config,"from_env",lambda:SimpleNamespace(max_seconds=600))
    monkeypatch.setattr(worker,"Controller",Denied)
    monkeypatch.setattr(worker,"Voice",Voice)
    with pytest.raises(RuntimeError): await worker.entrypoint(Context())
    assert events==["closed"]


@pytest.mark.asyncio
async def test_cleanup_closes_transport_and_clears_media_before_sdk_waits():
    import asyncio
    from worker import Voice
    sequence=[]
    sdk_waiting=asyncio.Event()
    finish=asyncio.Event()
    class Session:
        input=SimpleNamespace(set_audio_enabled=lambda value: sequence.append("input_disabled"))
        output=SimpleNamespace(set_audio_enabled=lambda value: sequence.append("output_disabled"),audio=SimpleNamespace(clear_buffer=lambda: sequence.append("cleared")))
        async def interrupt(self,**kwargs):
            sequence.append("interrupt")
            sdk_waiting.set()
            await finish.wait()
        async def aclose(self): sequence.append("session_closed")
    class HTTP:
        connector=None
        async def close(self): sequence.append("transport_closed")
    voice=Voice(None,None)
    voice.session=Session();voice.http=HTTP();voice.session_started=True
    close=asyncio.create_task(voice.aclose())
    await sdk_waiting.wait()
    assert sequence[:5]==["input_disabled","output_disabled","cleared","transport_closed","interrupt"]
    assert "session_closed" in sequence
    finish.set()
    await close
    assert "session_closed" in sequence


def test_sdk_genai_content_capture_is_disabled():
    from livekit.agents.telemetry import gen_ai
    assert not gen_ai.capture_content_enabled()


@pytest.mark.asyncio
async def test_automatic_dispatch_is_rejected(monkeypatch):
    import worker
    result=[]
    class Request:
        agent_name="macro-voice"
        job=SimpleNamespace(metadata='{"callId":"00000000-0000-0000-0000-000000000001","generation":"00000000-0000-0000-0000-000000000002"}',dispatch_id="")
        async def reject(self,**kwargs): result.append(kwargs)
        async def accept(self,**kwargs): raise AssertionError("must not accept automatic dispatch")
    monkeypatch.setattr(worker.Config,"from_env",lambda:SimpleNamespace(agent_name="macro-voice"))
    from backend_registrar import on_request
    await on_request(Request())
    assert result==[{"terminate":True}]


@pytest.mark.asyncio
async def test_cancelled_control_close_is_joined_by_shutdown():
    import asyncio
    from worker import Voice
    started=asyncio.Event()
    finish=asyncio.Event()
    closed=asyncio.Event()
    class HTTP:
        connector=None
        async def close(self):
            started.set()
            await finish.wait()
            closed.set()
    voice=Voice(None,None);voice.http=HTTP()
    control=asyncio.create_task(voice.aclose())
    await started.wait()
    control.cancel()
    with pytest.raises(asyncio.CancelledError): await control
    assert voice.closing_task is not None
    shutdown=asyncio.create_task(voice.aclose())
    finish.set()
    await shutdown
    assert closed.is_set() and voice.closing_task is None


@pytest.mark.asyncio
async def test_pause_unsubscribes_network_audio_and_resume_subscribes_fresh():
    from audio import Microphones
    changes=[]
    publication=SimpleNamespace(kind=rtc.TrackKind.KIND_AUDIO,source=rtc.TrackSource.SOURCE_MICROPHONE,track=None,set_subscribed=changes.append)
    participant=SimpleNamespace(identity="human",kind=rtc.ParticipantKind.PARTICIPANT_KIND_STANDARD,track_publications={"mic":publication})
    room=SimpleNamespace(remote_participants={"human":participant},on=lambda *args:None,off=lambda *args:None)
    first=Microphones(room,{"human"})
    assert changes==[True]
    await first.aclose()
    assert changes==[True,False]
    resumed=Microphones(room,{"human"})
    assert changes==[True,False,True]
    await resumed.aclose()
    assert changes==[True,False,True,False]


def test_gate_command_failure_does_not_print_ephemeral_credentials(monkeypatch,capsys):
    import subprocess
    from e2e import gate
    async def failed():
        raise subprocess.CalledProcessError(1,["docker","--keys","PRIVATE_SYNTHETIC_KEY"])
    monkeypatch.setattr(gate,"main",failed)
    with pytest.raises(SystemExit) as result: gate.run_gate()
    assert result.value.code==1
    captured=capsys.readouterr()
    assert "PRIVATE_SYNTHETIC_KEY" not in captured.err+captured.out
    assert "CalledProcessError" in captured.err
    assert "e2e/receipts/" in captured.err


@pytest.mark.asyncio
async def test_worker_trace_omits_private_exception_payload(monkeypatch):
    import worker
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export import SimpleSpanProcessor
    from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
    exporter=InMemorySpanExporter()
    provider=TracerProvider();provider.add_span_processor(SimpleSpanProcessor(exporter))
    monkeypatch.setattr(worker.trace,"get_tracer",lambda name:provider.get_tracer(name))
    async def failed(ctx): raise RuntimeError("PRIVATE_PROVIDER_PAYLOAD")
    monkeypatch.setattr(worker,"run_voice",failed)
    ctx=SimpleNamespace(job=SimpleNamespace(metadata='{"callId":"00000000-0000-0000-0000-000000000001","generation":"00000000-0000-0000-0000-000000000002"}'))
    with pytest.raises(RuntimeError): await worker.entrypoint(ctx)
    spans=exporter.get_finished_spans()
    assert len(spans)==1
    assert not spans[0].events
    assert "PRIVATE_PROVIDER_PAYLOAD" not in str(spans[0].attributes)
    assert spans[0].attributes["voice.outcome"]=="error"
    provider.shutdown()


def test_sdk_trace_export_redacts_provider_errors_and_content():
    from livekit.agents.telemetry import set_tracer_provider,tracer
    from opentelemetry import trace
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export import SimpleSpanProcessor
    from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
    exporter=InMemorySpanExporter();provider=TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    set_tracer_provider(provider,allow_pii=False)
    try:
        with pytest.raises(RuntimeError):
            with tracer.start_as_current_span("synthetic_sdk_error") as span:
                span.set_attribute("lk.pii.event","PRIVATE_PROVIDER_PAYLOAD")
                raise RuntimeError("PRIVATE_PROVIDER_PAYLOAD")
        spans=exporter.get_finished_spans()
        assert len(spans)==1
        data=str(spans[0].attributes)+str(spans[0].events)+str(spans[0].status)
        assert "PRIVATE_PROVIDER_PAYLOAD" not in data
        assert "lk.pii.event" not in spans[0].attributes
    finally:
        set_tracer_provider(trace.get_tracer_provider(),allow_pii=False)
        provider.shutdown()


def test_sdk_root_logger_callback_diagnostics_are_private():
    # The pinned RTC room callback catches use root logging.exception(), rather
    # than the livekit namespace. Source-path filtering must cover that path.
    record = logging.LogRecord("root", logging.ERROR, "/sdk/livekit/rtc/room.py", 1,
                               "PRIVATE_ROOM_EVENT", (), None, sinfo="PRIVATE_STACK")
    assert PrivateSDKLogs().filter(record)
    assert record.getMessage() == "voice SDK diagnostic category=sdk cause=none"
    assert record.stack_info is None
    assert "PRIVATE" not in str(record.__dict__)

@pytest.mark.parametrize("duration", [None, float("nan"), float("inf"), -1, 601])
def test_relative_control_duration_is_mandatory_and_bounded(duration):
    value = {"generation": "00000000-0000-0000-0000-000000000002", "controlVersion": 1,
             "desiredStatus": "running", "muted": False, "botIdentity": "bot-test",
             "roomName": "room", "expiresAt": "2026-01-01T00:00:00Z",
             "leaseSeconds": 10, "humanIdentities": ["human"]}
    if duration is not None:
        value["expiresInSeconds"] = duration
    with pytest.raises((KeyError, ValueError)):
        Control.parse(value)


@pytest.mark.asyncio
async def test_abandoned_provider_future_exception_is_redacted_by_real_loop_handler():
    import asyncio
    import io
    loop = asyncio.get_running_loop()
    output = io.StringIO()
    handler = logging.StreamHandler(output)
    handler.addFilter(PrivateSDKLogs())
    logger = logging.getLogger("asyncio")
    previous_handlers, previous_propagate = logger.handlers, logger.propagate
    previous_exception_handler = loop.get_exception_handler()
    logger.handlers, logger.propagate = [handler], False
    loop.set_exception_handler(None)
    future = loop.create_future()
    error = RuntimeError("PRIVATE_PROVIDER_EVENT_AUDIO")
    future.set_exception(error)
    try:
        loop.call_exception_handler({"message": "unretrieved provider future", "exception": error, "future": future})
        assert "voice SDK diagnostic category=sdk cause=runtime" in output.getvalue()
        assert "PRIVATE" not in output.getvalue()
    finally:
        future.exception()
        loop.set_exception_handler(previous_exception_handler)
        logger.handlers, logger.propagate = previous_handlers, previous_propagate
        handler.close()


@pytest.fixture
async def peer_factory(monkeypatch):
    peers = []
    original_session = aiohttp.ClientSession

    async def create(delay=0, blocked=False):
        peer = SimpleNamespace(ready=asyncio.Event(), close_received=asyncio.Event(),
                               release=asyncio.Event(), done=asyncio.Event(), code=None)
        if not blocked:
            peer.release.set()

        async def handler(request):
            socket = web.WebSocketResponse(autoclose=False)
            await socket.prepare(request)
            await socket.send_json({'type': 'session.created', 'event_id': 'synthetic',
                                    'session': {'id': 'synthetic', 'object': 'realtime.session',
                                                'model': 'gpt-realtime-mini'}})
            try:
                while True:
                    message = await socket.receive()
                    if message.type == aiohttp.WSMsgType.TEXT:
                        peer.ready.set()
                    elif message.type == aiohttp.WSMsgType.CLOSE:
                        peer.code = message.data
                        peer.close_received.set()
                        await peer.release.wait()
                        await asyncio.sleep(delay)
                        await socket.close(code=1000)
                        break
                    elif message.type in (aiohttp.WSMsgType.CLOSED, aiohttp.WSMsgType.ERROR):
                        break
            finally:
                peer.done.set()
            return socket

        app = web.Application()
        app.router.add_get('/v1/realtime', handler)
        runner = web.AppRunner(app, access_log=None, shutdown_timeout=.1)
        await runner.setup()
        # Real WebSocket framing over an owned Unix socket keeps this check
        # runnable in the documented namespace with every IP interface down.
        directory = tempfile.TemporaryDirectory(prefix='voice-close-')
        path = directory.name + '/peer.sock'
        site = web.UnixSite(runner, path)
        await site.start()
        peer.url = 'http://127.0.0.1/v1'
        def local_session(*args, **kwargs):
            return original_session(*args, connector=aiohttp.UnixConnector(path=path), **kwargs)
        monkeypatch.setattr(aiohttp, 'ClientSession', local_session)
        peers.append((peer, runner, directory))
        return peer

    yield create
    for peer, runner, directory in peers:
        peer.release.set()
        await runner.cleanup()
        directory.cleanup()


@pytest.mark.asyncio
@pytest.mark.parametrize('delay,expected_code', [(0, 1000), (.02, 1000), (.2, 1006)])
async def test_public_sdk_voice_close_confirms_fast_ack_and_bounds_slow_peer(peer_factory, delay, expected_code):
    peer = await peer_factory(delay=delay)
    http = ProviderHTTP()
    model = ProviderModel(base_url=peer.url, api_key='synthetic-loopback-only',
                          model='gpt-realtime-mini', http_session=http,
                          input_audio_transcription=None, tracing=None,
                          max_session_duration=None,
                          conn_options=APIConnectOptions(max_retry=0, timeout=1, liveness_timeout=1))
    model.session()
    voice = Voice(None, None)
    voice.model, voice.http = model, http
    try:
        await asyncio.wait_for(peer.ready.wait(), 1)
        socket, = http.sockets
        started = time.monotonic()
        assert await asyncio.wait_for(voice.aclose(), .8)
        assert time.monotonic() - started < .6
        assert socket.close_code == expected_code
        assert peer.code == 1000
        assert http.closed and (http.connector is None or http.connector.closed)
        assert socket.close_task.done() and socket.close_task.exception() is None
        assert voice.model is None and voice.http is None and not voice.cleanup_tasks
    finally:
        await http.close()
        await model.aclose()


@pytest.mark.asyncio
async def test_cancelled_and_concurrent_close_share_one_real_handshake(peer_factory):
    peer = await peer_factory(blocked=True)
    http = ProviderHTTP()
    socket = await http.ws_connect(peer.url + '/realtime')
    await socket.receive()  # synthetic initial server event
    receiving = asyncio.create_task(socket.receive())
    first = second = None
    raw_close = socket.socket.close
    calls = 0
    async def counted_close(*args, **kwargs):
        nonlocal calls
        calls += 1
        return await raw_close(*args, **kwargs)
    socket.socket.close = counted_close
    try:
        first = asyncio.create_task(socket.close())
        await asyncio.wait_for(peer.close_received.wait(), 1)
        first.cancel()
        second = asyncio.create_task(socket.close())
        await asyncio.sleep(0)
        assert not first.done() and not second.done()
        peer.release.set()
        with pytest.raises(asyncio.CancelledError):
            await asyncio.wait_for(first, .3)
        assert await asyncio.wait_for(second, .3) is False
        assert await socket.close() is False
        assert calls == 1 and socket.close_code == 1000
        assert socket.close_task.done() and socket.close_task.exception() is None
        await receiving
    finally:
        peer.release.set()
        await http.close()
        await asyncio.gather(*(t for t in (first, second, receiving) if t), return_exceptions=True)


@pytest.mark.asyncio
async def test_repeated_cancellation_keeps_close_owned_until_http_abort(peer_factory):
    peer = await peer_factory(blocked=True)
    http = ProviderHTTP()
    socket = await http.ws_connect(peer.url + '/realtime')
    await socket.receive()
    closing = asyncio.create_task(socket.close())
    try:
        await asyncio.wait_for(peer.close_received.wait(), 1)
        closing.cancel()
        await asyncio.sleep(0)
        closing.cancel()
        with pytest.raises(asyncio.CancelledError):
            await closing
        assert not socket.close_task.done()
        await asyncio.wait_for(http.close(), .3)
        assert http.closed and socket.close_task.done()
        assert socket.close_code == 1006
    finally:
        await http.close()
        await asyncio.gather(closing, return_exceptions=True)


@pytest.mark.asyncio
async def test_unresponsive_peer_keeps_existing_hard_transport_deadline(peer_factory):
    peer = await peer_factory(blocked=True)
    http = ProviderHTTP()
    model = ProviderModel(base_url=peer.url, api_key='synthetic-loopback-only',
                          model='gpt-realtime-mini', http_session=http,
                          input_audio_transcription=None, tracing=None, max_session_duration=None,
                          conn_options=APIConnectOptions(max_retry=0, timeout=1, liveness_timeout=1))
    model.session()
    voice = Voice(None, None)
    voice.model, voice.http = model, http
    try:
        await asyncio.wait_for(peer.ready.wait(), 1)
        socket, = http.sockets
        assert await asyncio.wait_for(voice.aclose(), .7)
        assert peer.close_received.is_set() and peer.code == 1000
        assert socket.close_code == 1006
        assert http.closed and socket.close_task.done()
    finally:
        await http.close()
        await model.aclose()

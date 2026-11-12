import logging
from types import SimpleNamespace
import pytest
from livekit import rtc
from audio import eligible
from config import Config
from control import Control
from worker import PrivateSDKLogs, metadata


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
    assert record.msg=="voice SDK diagnostic suppressed"
    assert record.exc_info is None
    assert "lk.pii.event" not in record.__dict__


def test_dispatch_requires_valid_identifiers():
    with pytest.raises((ValueError,KeyError)):
        metadata('{"callId":"../../room", "generation":"arbitrary"}')

@pytest.mark.asyncio
@pytest.mark.parametrize("stall", ["connect", "provider"])
@pytest.mark.parametrize("wall_skew", [-3600,3600])
async def test_lease_watchdog_cancels_stalled_startup(monkeypatch, stall, wall_skew):
    import asyncio
    import time
    import worker
    wall=time.time()+wall_skew
    monkeypatch.setattr(worker.time,"time",lambda:wall)
    generation="00000000-0000-0000-0000-000000000002"
    entered=asyncio.Event()
    cancelled=asyncio.Event()
    closed=asyncio.Event()
    blocked=asyncio.Event()

    class FakeController:
        def __init__(self,*args): pass
        async def request(self,op,*args):
            return Control(generation,1,"running",False,f"bot|{generation}","room",time.time()+10,0.05,frozenset({"human"}),0.05)
        async def aclose(self): pass

    class FakeVoice:
        def __init__(self,*args): self.failed=__import__("asyncio").Event()
        async def apply(self,control):
            if stall=="provider":
                entered.set()
                try: await blocked.wait()
                finally: cancelled.set()
        async def aclose(self): closed.set()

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
        async def aclose(self): events.append("closed")
    class Voice:
        def __init__(self,*args): self.failed=__import__("asyncio").Event()
        async def apply(self,*args): events.append("provider")
        async def aclose(self): pass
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
    voice.session=Session();voice.http=HTTP()
    close=asyncio.create_task(voice.aclose())
    await sdk_waiting.wait()
    assert sequence==["input_disabled","output_disabled","cleared","transport_closed","interrupt"]
    finish.set()
    await close
    assert sequence[-1]=="session_closed"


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
    await worker.on_request(Request())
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


def test_control_requires_db_clock_relative_expiry():
    value={"generation":"00000000-0000-0000-0000-000000000002","controlVersion":1,"desiredStatus":"running","muted":False,"botIdentity":"bot","roomName":"room","expiresAt":"2026-11-12T00:00:00Z","leaseSeconds":10,"humanIdentities":["human"]}
    with pytest.raises(KeyError): Control.parse(value)
    value["expiresInSeconds"]=float("inf")
    with pytest.raises(ValueError): Control.parse(value)
    value["expiresInSeconds"]=30
    assert Control.parse(value).expires_in_seconds==30

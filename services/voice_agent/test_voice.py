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
            if op == "heartbeat" and entered.is_set():
                await blocked.wait()
            return Control(generation,1,"running",False,f"bot|{generation}","room",time.time()+10,0.05,frozenset({"human"}))

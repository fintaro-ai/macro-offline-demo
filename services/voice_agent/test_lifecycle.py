"""Barrier regressions for independently polled admission and bounded teardown."""
import asyncio
from dataclasses import replace
import json
import time
from types import SimpleNamespace

import pytest
from livekit import rtc

from control import Control
import worker


GENERATION = "00000000-0000-0000-0000-000000000002"
CALL = "00000000-0000-0000-0000-000000000001"


class Scenario:
    def __init__(self, monkeypatch, connect=True, block_start=False):
        self.control = Control(GENERATION, 1, "running", False, "vcd-" + "0" * 64 + "-00000000-0000-4000-8000-000000000002", "room", time.time() + 600, 10, frozenset({"human"}), expires_in_seconds=600)
        self.requests = asyncio.Queue()
        self.connect_entered = asyncio.Event()
        self.connect_gate = asyncio.Event()
        if connect:
            self.connect_gate.set()
        self.start_gate = asyncio.Event()
        if not block_start:
            self.start_gate.set()
        self.start_entered = asyncio.Queue()
        self.start_finished = asyncio.Queue()
        self.shutdown = asyncio.Event()
        self.releases = []
        self.http = []
        self.sessions = []
        self.voices = []
        self.controller_closes = 0
        scenario = self

        class Controller:
            version = None
            def __init__(self, *args):
                scenario.controller = self
            async def request(self, operation, observed="connecting"):
                value = scenario.control
                scenario.requests.put_nowait((operation, value, self.version, observed))
                if operation == "release":
                    scenario.releases.append(observed)
                    return None
                return value
            async def grant(self, control):
                return {}
            async def aclose(self):
                scenario.controller_closes += 1

        class Context:
            job = SimpleNamespace(metadata=json.dumps({"callId": CALL, "generation": GENERATION}), room=SimpleNamespace(name="room"), dispatch_id="dispatch")
            room = SimpleNamespace(on=lambda *args: lambda callback: callback, remote_participants={"human": SimpleNamespace(identity="human", kind=rtc.ParticipantKind.PARTICIPANT_KIND_STANDARD)})
            def add_shutdown_callback(self, callback):
                self.callback = callback
            async def connect(self, **kwargs):
                scenario.connect_entered.set()
                # Model RTC startup which acknowledges cancellation only later.
                while not scenario.connect_gate.is_set():
                    try:
                        await scenario.connect_gate.wait()
                    except asyncio.CancelledError:
                        continue
            def shutdown(self, **kwargs):
                self.reason = kwargs["reason"]
                scenario.shutdown.set()

        class HTTP:
            connector = None
            def __init__(self, **kwargs):
                self.closed = False
                scenario.http.append(self)
            async def close(self):
                self.closed = True

        class Model:
            def fence(self):
                self.closed = True
            def __init__(self, **kwargs):
                self.closed = False
            async def aclose(self):
                self.closed = True

        class Media:
            def __init__(self, *args):
                self.input = SimpleNamespace()
                self.output = SimpleNamespace(clear_buffer=lambda: None)
                self.closed = False
            def fence(self):
                self.closed = True
            async def aclose(self):
                self.closed = True
            async def start(self, control, grant):
                scenario.connect_entered.set()
                while not scenario.connect_gate.is_set():
                    try:
                        await scenario.connect_gate.wait()
                    except asyncio.CancelledError:
                        continue


        class Session:
            def __init__(self, **kwargs):
                self.input_enabled = self.output_enabled = True
                self.input = SimpleNamespace(set_audio_enabled=lambda value: setattr(self, "input_enabled", value))
                self.output = SimpleNamespace(set_audio_enabled=lambda value: setattr(self, "output_enabled", value), audio=SimpleNamespace(clear_buffer=lambda: None))
                self.closed = False
                scenario.sessions.append(self)
            def on(self, event):
                return lambda callback: callback
            async def start(self, *args, **kwargs):
                scenario.start_entered.put_nowait(self)
                # An SDK may swallow cancellation while connecting and enable
                # media when its late result arrives. The worker must re-fence it.
                while not scenario.start_gate.is_set():
                    try:
                        await scenario.start_gate.wait()
                    except asyncio.CancelledError:
                        continue
                self.input_enabled = self.output_enabled = True
                scenario.start_finished.put_nowait(self)
            async def interrupt(self, **kwargs):
                pass
            async def aclose(self):
                self.closed = True

        class Voice(worker.Voice):
            def __init__(self, *args):
                super().__init__(*args)
                scenario.voices.append(self)

        monkeypatch.setattr(worker.Config, "from_env", lambda: SimpleNamespace(max_seconds=600, base_url="http://127.0.0.1/v1", key="synthetic", model="synthetic"))
        monkeypatch.setattr(worker, "Controller", Controller)
        monkeypatch.setattr(worker, "Voice", Voice)
        monkeypatch.setattr(worker, "VccliMedia", Media)
        monkeypatch.setattr(worker, "AgentSession", Session)
        monkeypatch.setattr(worker, "ProviderModel", Model)
        monkeypatch.setattr(worker.aiohttp, "ClientSession", HTTP)
        monkeypatch.setattr(worker, "POLL_INTERVAL", 0.005)
        self.ctx = Context()

    def change(self, **kwargs):
        self.control = replace(self.control, version=self.control.version + 1, **kwargs)

    async def request_seen(self, predicate):
        async with asyncio.timeout(1):
            while True:
                request = await self.requests.get()
                if predicate(request):
                    return request

    async def finish(self, task, allow_cancelled=False):
        async with asyncio.timeout(3):
            result = await asyncio.gather(task, return_exceptions=True)
        assert (result[0] is None or isinstance(result[0], RuntimeError)
                or allow_cancelled and isinstance(result[0], asyncio.CancelledError))


@pytest.mark.asyncio
@pytest.mark.parametrize("update", [{"desired": "paused"}, {"muted": True}, {"desired": "removed"}])
async def test_controls_poll_while_rtc_connect_is_blocked(monkeypatch, update):
    scenario = Scenario(monkeypatch, connect=False)
    task = asyncio.create_task(worker.run_voice(scenario.ctx))
    await scenario.connect_entered.wait()
    scenario.change(**update)
    await scenario.request_seen(lambda item: item[0] == "heartbeat" and item[1].version == 2)
    assert not scenario.http
    scenario.connect_gate.set()
    if update.get("desired") != "removed":
        await scenario.request_seen(lambda item: item[2] == 2 and item[3] == "paused")
        assert not scenario.http
        scenario.change(desired="removed")
    await scenario.finish(task)
    assert not scenario.http
    assert scenario.shutdown.is_set()


@pytest.mark.asyncio
@pytest.mark.parametrize("resume", [False, True])
async def test_remove_during_cancellation_resistant_provider_start(monkeypatch, resume):
    scenario = Scenario(monkeypatch, block_start=not resume)
    task = asyncio.create_task(worker.run_voice(scenario.ctx))
    await asyncio.wait_for(scenario.start_entered.get(), 1)
    if resume:
        await scenario.start_finished.get()
        scenario.change(desired="paused")
        await scenario.request_seen(lambda item: item[2] == 2 and item[3] == "paused")
        assert scenario.http[0].closed
        scenario.start_gate.clear()
        scenario.change(desired="running")
        await asyncio.wait_for(scenario.start_entered.get(), 1)
    scenario.change(desired="removed")
    await asyncio.wait_for(scenario.shutdown.wait(), 2)
    # Cleanup is independent of the still-blocked application's cancellation.
    assert all(http.closed for http in scenario.http)
    assert all(session.closed for session in scenario.sessions)
    assert not scenario.releases, "unjoined provider startup must not free its lease"
    scenario.start_gate.set()
    await asyncio.wait_for(scenario.start_finished.get(), 1)
    await scenario.finish(task)
    assert all(not session.input_enabled and not session.output_enabled for session in scenario.sessions)
    assert scenario.voices[0].terminal
    assert scenario.voices[0].observed != "listening" or resume


@pytest.mark.asyncio
async def test_preopen_authorization_refresh_can_prevent_all_provider_resources(monkeypatch):
    scenario = Scenario(monkeypatch)
    voice = scenario.voices[0] if scenario.voices else worker.Voice(scenario.ctx.room, worker.Config.from_env())
    entered = asyncio.Event()
    answer = asyncio.Event()
    async def fresh_authorization():
        entered.set()
        await answer.wait()
        return replace(scenario.control, desired="paused", version=2)
    application = asyncio.create_task(voice.apply(scenario.control, authorize=fresh_authorization))
    await entered.wait()
    assert not scenario.http
    answer.set()
    await application
    assert not scenario.http
    assert not scenario.sessions


@pytest.mark.asyncio
async def test_pending_heartbeat_cannot_retroactively_renew_old_lease(monkeypatch):
    scenario = Scenario(monkeypatch, connect=False)
    entered, answer = asyncio.Event(), asyncio.Event()
    clock = [100.0]
    monkeypatch.setattr(worker, "time", SimpleNamespace(monotonic=lambda: clock[0], time=time.time))
    original = worker.Controller.request
    async def request(self, operation, *args):
        if operation == "heartbeat":
            entered.set()
            await answer.wait()
        return await original(self, operation, *args)
    monkeypatch.setattr(worker.Controller, "request", request)
    task = asyncio.create_task(worker.run_voice(scenario.ctx))
    await entered.wait()
    clock[0] = 116.0
    answer.set()
    await asyncio.wait_for(scenario.shutdown.wait(), 2)
    scenario.connect_gate.set()
    await scenario.finish(task)
    assert not scenario.http


@pytest.mark.asyncio
async def test_sync_and_async_close_errors_do_not_skip_other_stages():
    voice = worker.Voice(None, None)
    attempted = []
    def sync_failure(name):
        def fail(*args):
            attempted.append(name)
            raise RuntimeError("PRIVATE_PAYLOAD")
        return fail
    def async_failure(name):
        async def fail(*args, **kwargs):
            attempted.append(name)
            raise RuntimeError("PRIVATE_PAYLOAD")
        return fail
    async def http_close():
        attempted.append("http")
    voice.session_started = True
    voice.session = SimpleNamespace(input=SimpleNamespace(set_audio_enabled=sync_failure("input")), output=SimpleNamespace(set_audio_enabled=sync_failure("output"), audio=SimpleNamespace(clear_buffer=sync_failure("clear"))), interrupt=async_failure("interrupt"), aclose=async_failure("session"))
    voice.microphones = SimpleNamespace(fence=sync_failure("mic_fence"), aclose=async_failure("microphones"))
    voice.model = SimpleNamespace(aclose=async_failure("model"))
    voice.http = SimpleNamespace(connector=SimpleNamespace(close=async_failure("connector")), close=http_close)
    assert await voice.aclose() is False
    assert set(attempted) == {"input", "output", "clear", "interrupt", "session", "mic_fence", "microphones", "model", "connector", "http"}
    assert voice.session is not None and voice.http is not None
    assert voice.failed.is_set()
    assert "PRIVATE_PAYLOAD" not in str(voice.failures)


@pytest.mark.asyncio
async def test_close_bound_does_not_wait_for_cancellation_resistant_cleanup():
    voice = worker.Voice(None, None)
    entered, cancelled, finish, transport_closed = (asyncio.Event() for _ in range(4))
    async def blocked_close():
        entered.set()
        while not finish.is_set():
            try:
                await finish.wait()
            except asyncio.CancelledError:
                cancelled.set()
    async def http_close():
        transport_closed.set()
    voice.model = SimpleNamespace(aclose=blocked_close)
    voice.http = SimpleNamespace(connector=None, close=http_close)
    start = time.monotonic()
    assert await asyncio.wait_for(voice.aclose(), 1.5) is False
    assert time.monotonic() - start < 1.4
    assert entered.is_set() and transport_closed.is_set()
    await asyncio.wait_for(cancelled.wait(), .2)
    assert voice.model is not None and voice.cleanup_tasks
    finish.set()
    await asyncio.gather(*voice.cleanup_tasks, return_exceptions=True)


@pytest.mark.asyncio
async def test_concurrent_close_callers_join_one_cleanup():
    voice = worker.Voice(None, None)
    entered, finish = asyncio.Event(), asyncio.Event()
    calls = 0
    async def http_close():
        nonlocal calls
        calls += 1
        entered.set()
        await finish.wait()
    voice.http = SimpleNamespace(connector=None, close=http_close)
    first = asyncio.create_task(voice.aclose())
    await entered.wait()
    second = asyncio.create_task(voice.aclose())
    finish.set()
    assert await first is True
    assert await second is True
    assert calls == 1


@pytest.mark.asyncio
async def test_denied_duplicate_claim_never_releases_other_owner(monkeypatch):
    scenario = Scenario(monkeypatch)
    original = worker.Controller.request
    async def denied(self, operation, *args):
        if operation == "claim":
            raise RuntimeError("voice admission denied")
        return await original(self, operation, *args)
    monkeypatch.setattr(worker.Controller, "request", denied)
    with pytest.raises(RuntimeError, match="voice admission denied"):
        await worker.run_voice(scenario.ctx)
    assert not scenario.releases and not scenario.http
    assert not scenario.connect_entered.is_set()
    assert scenario.shutdown.is_set() and scenario.controller_closes == 1


@pytest.mark.asyncio
async def test_preopen_refresh_superseding_pause_keeps_job_resumable(monkeypatch):
    scenario = Scenario(monkeypatch)
    original = worker.Voice.apply
    superseded = False
    async def apply(self, control, authorize=None, epoch=None):
        nonlocal superseded
        if control.desired == "running" and not superseded:
            superseded = True
            async def changed_authorization():
                scenario.change(desired="paused")
                return await authorize()
            return await original(self, control, authorize=changed_authorization, epoch=epoch)
        return await original(self, control, authorize=authorize, epoch=epoch)
    monkeypatch.setattr(worker.Voice, "apply", apply)
    task = asyncio.create_task(worker.run_voice(scenario.ctx))
    await scenario.request_seen(lambda item: item[2] == 2 and item[3] == "paused")
    assert not scenario.http and not scenario.shutdown.is_set()
    scenario.change(desired="running")
    await asyncio.wait_for(scenario.start_entered.get(), 1)
    await scenario.start_finished.get()
    scenario.change(desired="removed")
    await scenario.finish(task)
    assert scenario.http and all(http.closed for http in scenario.http)


@pytest.mark.asyncio
async def test_concurrent_shutdown_callbacks_share_cleanup_and_unconditional_job_shutdown(monkeypatch):
    scenario = Scenario(monkeypatch, block_start=True)
    task = asyncio.create_task(worker.run_voice(scenario.ctx))
    await asyncio.wait_for(scenario.start_entered.get(), 1)
    entered, finish = asyncio.Event(), asyncio.Event()
    http = scenario.http[0]
    calls = 0
    async def close_http():
        nonlocal calls
        calls += 1
        entered.set()
        await finish.wait()
        http.closed = True
    http.close = close_http
    first = asyncio.create_task(scenario.ctx.callback())
    await entered.wait()
    second = asyncio.create_task(scenario.ctx.callback())
    assert not scenario.shutdown.is_set()
    finish.set()
    await asyncio.wait_for(asyncio.gather(first, second), 2)
    assert calls == 1 and scenario.controller_closes == 1
    assert scenario.shutdown.is_set() and http.closed
    assert not scenario.releases
    scenario.start_gate.set()
    await scenario.start_finished.get()
    await scenario.finish(task, allow_cancelled=True)


@pytest.mark.asyncio
async def test_confirmed_removed_release_acknowledges_latest_terminal_version(monkeypatch):
    scenario = Scenario(monkeypatch)
    task = asyncio.create_task(worker.run_voice(scenario.ctx))
    await asyncio.wait_for(scenario.start_finished.get(), 1)
    await scenario.request_seen(lambda item: item[2] == 1 and item[3] == "listening")
    scenario.change(desired="removed")
    await scenario.finish(task)
    release = await scenario.request_seen(lambda item: item[0] == "release")
    assert release[2] == 2
    assert scenario.releases == ["stopped"]
    assert all(http.closed for http in scenario.http)


@pytest.mark.asyncio
async def test_raised_provider_start_error_releases_error_without_raw_payload(monkeypatch):
    scenario = Scenario(monkeypatch)
    async def failed_start(self, *args, **kwargs):
        raise RuntimeError("PRIVATE_PROVIDER_PAYLOAD")
    monkeypatch.setattr(worker.AgentSession, "start", failed_start)
    task = asyncio.create_task(worker.run_voice(scenario.ctx))
    await scenario.finish(task)
    assert scenario.releases == ["error"]
    assert all(http.closed for http in scenario.http)
    assert scenario.shutdown.is_set()


@pytest.mark.asyncio
async def test_public_provider_sessions_close_before_sdk_drain():
    closed = asyncio.Event()
    sequence = []
    async def provider_close():
        sequence.append("provider")
        closed.set()
    async def sdk_close():
        await closed.wait()
        sequence.append("sdk")
    async def http_close():
        sequence.append("http")
    async def model_close():
        sequence.append("model")
    voice = worker.Voice(None, None)
    voice.model = SimpleNamespace(sessions=[SimpleNamespace(aclose=provider_close)], aclose=model_close)
    voice.session = SimpleNamespace(input=SimpleNamespace(set_audio_enabled=lambda value: None), output=SimpleNamespace(set_audio_enabled=lambda value: None, audio=None), aclose=sdk_close)
    voice.http = SimpleNamespace(connector=None, close=http_close)
    assert await voice.aclose() is True
    assert sequence.index("provider") < sequence.index("http") < sequence.index("sdk")


@pytest.mark.asyncio
async def test_preopen_removed_response_is_not_a_provider_failure(monkeypatch):
    scenario = Scenario(monkeypatch)
    original = worker.Voice.apply
    async def removed_before_open(self, control, authorize=None, epoch=None):
        async def removed_authorization():
            scenario.change(desired="removed")
            return await authorize()
        return await original(self, control, authorize=removed_authorization, epoch=epoch)
    monkeypatch.setattr(worker.Voice, "apply", removed_before_open)
    await scenario.finish(asyncio.create_task(worker.run_voice(scenario.ctx)))
    assert not scenario.http
    assert scenario.releases == ["stopped"]
    assert scenario.controller.version == 2
    assert not scenario.voices[0].failed.is_set()


@pytest.mark.asyncio
@pytest.mark.parametrize("wallclock_offset", [-10_000_000_000, 10_000_000_000])
async def test_database_durations_admit_and_expire_independent_of_worker_wallclock(monkeypatch, wallclock_offset):
    scenario = Scenario(monkeypatch)
    # The absolute timestamp is deliberately unrelated to the worker clock.
    # Only the server's DB-as-of remaining duration may drive worker deadlines.
    scenario.control = replace(scenario.control, expires_at=12345.0, expires_in_seconds=5.0)
    clock = [100.0]
    wallclock = time.time() + wallclock_offset
    monkeypatch.setattr(worker, "time", SimpleNamespace(monotonic=lambda: clock[0], time=lambda: wallclock))
    task = asyncio.create_task(worker.run_voice(scenario.ctx))
    await asyncio.wait_for(scenario.start_finished.get(), 1)
    assert scenario.http and not scenario.shutdown.is_set()
    clock[0] = 103.0  # Past initial DB duration minus the fixed cleanup reserve.
    await asyncio.wait_for(scenario.shutdown.wait(), 2)
    await scenario.finish(task)
    assert all(http.closed for http in scenario.http)
    assert scenario.releases == ["stopped"]


@pytest.mark.asyncio
async def test_pause_resume_and_larger_fresh_duration_cannot_extend_initial_hard_deadline(monkeypatch):
    scenario = Scenario(monkeypatch)
    scenario.control = replace(scenario.control, expires_in_seconds=10.0)
    clock = [100.0]
    monkeypatch.setattr(worker, "time", SimpleNamespace(monotonic=lambda: clock[0], time=lambda: -10_000_000_000.0))
    task = asyncio.create_task(worker.run_voice(scenario.ctx))
    await asyncio.wait_for(scenario.start_finished.get(), 1)
    clock[0] = 103.0
    scenario.change(desired="paused", expires_in_seconds=600.0)
    await scenario.request_seen(lambda item: item[2] == 2 and item[3] == "paused")
    assert scenario.http[0].closed
    clock[0] = 106.0
    scenario.change(desired="running", expires_in_seconds=600.0)
    await asyncio.wait_for(scenario.start_finished.get(), 1)
    assert len(scenario.http) == 2 and not scenario.shutdown.is_set()
    clock[0] = 108.0  # Still before renewed leases, past original hard fence.
    await asyncio.wait_for(scenario.shutdown.wait(), 2)
    await scenario.finish(task)
    assert all(http.closed for http in scenario.http)
    assert scenario.releases == ["stopped"]


@pytest.mark.asyncio
async def test_fresh_shorter_database_duration_shrinks_hard_deadline_permanently(monkeypatch):
    scenario = Scenario(monkeypatch)
    clock = [100.0]
    monkeypatch.setattr(worker, "time", SimpleNamespace(monotonic=lambda: clock[0], time=lambda: 0.0))
    task = asyncio.create_task(worker.run_voice(scenario.ctx))
    await asyncio.wait_for(scenario.start_finished.get(), 1)
    clock[0] = 101.0
    scenario.control = replace(scenario.control, expires_in_seconds=5.0)
    await scenario.request_seen(lambda item: item[0] == "heartbeat" and item[1].expires_in_seconds == 5.0)
    assert not scenario.shutdown.is_set()
    clock[0] = 104.0
    scenario.control = replace(scenario.control, expires_in_seconds=600.0)
    await asyncio.wait_for(scenario.shutdown.wait(), 2)
    await scenario.finish(task)
    assert all(http.closed for http in scenario.http)
    assert scenario.releases == ["stopped"]


@pytest.mark.asyncio
async def test_worker_never_unpublishes_direct_room_audio():
    attempted = []
    async def unpublish(sid):
        attempted.append(sid)
        if sid == "failed":
            raise RuntimeError("PRIVATE_FFI_PAYLOAD")
    async def close_model():
        attempted.append("model")
    publications = {sid: SimpleNamespace(kind=rtc.TrackKind.KIND_AUDIO) for sid in ("failed", "other")}
    participant = SimpleNamespace(track_publications=publications, unpublish_track=unpublish)
    room = SimpleNamespace(isconnected=lambda: True, local_participant=participant)
    voice = worker.Voice(room, None)
    voice.model = SimpleNamespace(aclose=close_model)
    assert await voice.aclose() is True
    assert attempted == ["model"]
    assert not voice.failures


@pytest.mark.asyncio
@pytest.mark.parametrize("api_error,http_closed,confirmed", [(True, True, True), (True, False, False), (False, True, False)])
async def test_historical_provider_error_requires_independent_transport_close(api_error, http_closed, confirmed):
    from livekit.agents import APIConnectionError
    async def provider_close():
        if api_error:
            raise APIConnectionError(message="PRIVATE_PROVIDER_PAYLOAD")
        raise RuntimeError("PRIVATE_UNKNOWN_CLOSE_FAILURE")
    async def model_close():
        pass
    async def http_close():
        http.closed = http_closed
    http = SimpleNamespace(connector=None, close=http_close, closed=False)
    voice = worker.Voice(None, None)
    voice.model = SimpleNamespace(sessions=[SimpleNamespace(aclose=provider_close)], aclose=model_close)
    voice.http = http
    assert await voice.aclose() is confirmed
    assert voice.failed.is_set()
    if confirmed:
        assert voice.close_errors == {"provider_session_close"}
        assert not voice.failures and voice.http is None
    else:
        assert "closure_uncertain" in voice.failures and voice.http is http
    assert "PRIVATE" not in str(voice.failures) + str(voice.close_errors)

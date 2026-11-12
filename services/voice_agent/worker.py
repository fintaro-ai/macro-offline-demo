"""One explicitly dispatched, fenced realtime voice session per call generation."""
import asyncio
import json
import logging
import multiprocessing as mp
import os
import time
import uuid

# Enforce the SDK's documented privacy controls before it adopts any exporter.
os.environ["LIVEKIT_TELEMETRY_ALLOW_PII"] = "false"
os.environ["OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT"] = "false"

import aiohttp
from livekit import rtc
from livekit.agents import Agent, AgentServer, AgentSession, AutoSubscribe, JobContext, JobRequest, JobExecutorType, cli
from livekit.agents import APIConnectOptions, APIError
from livekit.agents.voice import room_io
from livekit.agents.telemetry import gen_ai, set_tracer_provider
from livekit.plugins.openai import realtime
from opentelemetry import trace
from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator

from audio import Microphones
from config import Config
from control import Controller
from lifecycle import bounded

CLEANUP_MARGIN = 3.0
# SDK defaults permit message capture even with no exporter configured.
gen_ai.set_capture_content(False)
set_tracer_provider(trace.get_tracer_provider(), allow_pii=False)


class PrivateSDKLogs(logging.Filter):
    """Provider exceptions may contain complete raw events, including audio/text."""
    def filter(self, record):
        source = record.pathname.replace("\\", "/")
        if (record.name.startswith(("livekit", "openai", "aiohttp", "httpx", "httpcore", "asyncio"))
                or any(part in source for part in ("/livekit/", "/openai/", "/aiohttp/", "/httpx/", "/httpcore/"))):
            record.msg = "voice SDK diagnostic suppressed"
            record.args = ()
            record.exc_info = None
            record.exc_text = None
            record.stack_info = None
            for key in list(record.__dict__):
                if key not in logging.LogRecord("", 0, "", 0, "", (), None).__dict__:
                    del record.__dict__[key]
        return True


def install_private_logging():
    # Filter at each output handler, including CLI handlers installed after import.
    for handler in logging.getLogger().handlers:
        handler.addFilter(PrivateSDKLogs())
    logging.getLogger("livekit").setLevel(logging.ERROR)
    logging.getLogger("openai").setLevel(logging.CRITICAL)


class ProviderModel(realtime.RealtimeModel):
    """Own the public realtime-session handles as well as the HTTP transport."""
    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.sessions = set()
        self.closed = False

    def session(self, *, turn_detection_disabled=False):
        if self.closed:
            raise RuntimeError("voice provider fenced")
        session = super().session(turn_detection_disabled=turn_detection_disabled)
        self.sessions.add(session)
        return session

    def fence(self):
        self.closed = True


class Voice:
    def __init__(self, room, config):
        self.room = room
        self.config = config
        self.session = None
        self.session_started = False
        self.model = None
        self.microphones = None
        self.http = None
        self.observed = "connecting"
        self.failed = asyncio.Event()
        self.lock = asyncio.Lock()
        self.closing_task = None
        self.cleanup_tasks = set()
        self.output_publications = {}
        self.failures = set()
        self.close_errors = set()
        self.epoch = 0
        self.terminal = False

    def _attempt(self, name, action):
        try:
            return action()
        except Exception:
            self.failures.add(name)
            self.failed.set()

    def fence(self, terminal=False):
        """Revoke media before any cancellation or asynchronous bookkeeping."""
        self.epoch += 1
        self.terminal |= terminal
        if isinstance(self.model, ProviderModel):
            self._attempt("provider_fence", lambda: self.model.fence())
        if self.microphones:
            self._attempt("microphone_fence", self.microphones.fence)
        if self.session:
            session = self.session
            self._attempt("input_disable", lambda: session.input.set_audio_enabled(False))
            self._attempt("output_disable", lambda: session.output.set_audio_enabled(False))
            self._attempt("output_clear", lambda: session.output.audio and session.output.audio.clear_buffer())
        return self.epoch

    async def apply(self, control, authorize=None, epoch=None):
        async with self.lock:
            if epoch is None:
                epoch = self.epoch
            if self.terminal or epoch != self.epoch:
                return
            if control.desired != "running" or control.muted:
                if not await self.aclose():
                    self.failed.set()
                else:
                    self.observed = "paused"
                return
            if self.session:
                self.microphones.reconcile(control.humans)
                return
            # The caller performs a fresh authenticated request here, after RTC
            # connect and directly before allocating any provider resources.
            if authorize is not None:
                control = await authorize()
            if self.terminal or epoch != self.epoch or control.desired != "running" or control.muted:
                return
            try:
                self.http = aiohttp.ClientSession(trust_env=False)
                self.model = ProviderModel(
                    base_url=self.config.base_url, api_key=self.config.key, model=self.config.model,
                    input_audio_transcription=None, tracing=None,
                    http_session=self.http, max_session_duration=None,
                    conn_options=APIConnectOptions(max_retry=0, timeout=5, liveness_timeout=5),
                )
                self.session = AgentSession(llm=self.model, turn_detection="realtime_llm", user_away_timeout=None, session_close_transcript_timeout=0)
                current_session = self.session

                @current_session.on("error")
                def error(event):
                    if self.session is current_session and self.closing_task is None and not event.error.recoverable:
                        self.failed.set()

                @current_session.on("close")
                def session_closed(event):
                    if self.session is current_session and self.closing_task is None:
                        self.failed.set()

                self.microphones = Microphones(self.room, control.humans)
                current_session.input.audio = self.microphones.input

                @current_session.on("agent_state_changed")
                def state(event):
                    if self.session is current_session and epoch == self.epoch and not self.terminal:
                        self.observed = "speaking" if event.new_state == "speaking" else "listening"

                try:
                    await current_session.start(
                        Agent(instructions="You are the call's AI participant. Reply briefly when addressed. Do not claim named speaker attribution."),
                        room=self.room, record=False, session_host=False,
                        room_options=room_io.RoomOptions(
                            audio_input=False, audio_output=True, text_input=False, text_output=False,
                            close_on_disconnect=False, delete_room_on_close=False,
                        ),
                    )
                finally:
                    # SDK startup may suppress cancellation and return after teardown.
                    # Never publish a successful state or retain its re-enabled media.
                    if self.terminal or epoch != self.epoch:
                        self._attempt("late_input_disable", lambda: current_session.input.set_audio_enabled(False))
                        self._attempt("late_output_disable", lambda: current_session.output.set_audio_enabled(False))
                        self._attempt("late_output_clear", lambda: current_session.output.audio and current_session.output.audio.clear_buffer())
                if not self.terminal and epoch == self.epoch:
                    self.session_started = True
                    self.observed = "listening"
            except Exception:
                # Admission/authorizer failures happen above this provider-only
                # section and must not be mislabeled as provider errors.
                self.failed.set()
                raise

    async def _close_resources(self):
        # Keep every handle until closure is confirmed. A timeout is uncertainty,
        # never evidence that capacity can safely be released.
        self.fence()
        session, model, microphones, http = self.session, self.model, self.microphones, self.http
        transport = []
        def launch(name, action, target):
            async def stage():
                try:
                    await action()
                except BaseException:
                    self.failures.add(name)
                    self.failed.set()
                    raise
            task = asyncio.create_task(stage(), name=name)
            self.cleanup_tasks.add(task)
            target.append(task)
        # The plugin model's aclose() does not close externally supplied HTTP
        # or its realtime sessions. Close those public handles before the SDK
        # drain that otherwise waits for their generation channels to finish.
        for provider_session in getattr(model, "sessions", ()):
            launch("provider_session_close", provider_session.aclose, transport)
        # Permit the public session close prefix to revoke generation channels
        # and initiate WS close before hard-aborting HTTP; never join it unbounded.
        provider_tasks = list(transport)
        if transport:
            await asyncio.wait(transport, timeout=0.1)
        connector = None
        if http:
            if http.connector is not None:
                connector = http.connector
                launch("connector_close", lambda: connector.close(abort_ssl=True), transport)
            launch("http_close", http.close, transport)
        transport_ok = await bounded(transport, 0.4)
        hard_tasks = transport[len(provider_tasks):]
        if (not transport_ok and provider_tasks and http and http.closed
                and (connector is None or connector.closed)):
            # Public RealtimeSession.aclose revokes its generation/message
            # channels then awaits the provider main task. An already-terminated
            # provider task re-raises its historical APIError. This is a confirmed
            # terminal failure only when every session task has settled and the
            # independently owned HTTP/connector close is proven successful.
            settled = all(task.done() and not task.cancelled() for task in provider_tasks)
            hard_closed = all(task.done() and not task.cancelled() and task.exception() is None
                              for task in hard_tasks)
            if settled and hard_closed:
                errors = [task.exception() for task in provider_tasks]
                if all(error is None or isinstance(error, APIError) for error in errors):
                    transport_ok = True
                    self.failures.discard("provider_session_close")
                    self.close_errors.add("provider_session_close")
                    self.failed.set()
                    logging.getLogger("macro.voice").error("voice provider failure confirmed after transport closure")
        cleanup = []
        # RoomIO closes its AudioSource but leaves local publications behind.
        # These are this job's bot output tracks, never remote human tracks.
        if self.room and getattr(self.room, "isconnected", lambda: False)():
            participant = self.room.local_participant
            for sid, publication in list(participant.track_publications.items()):
                if publication.kind == rtc.TrackKind.KIND_AUDIO:
                    self.output_publications[sid] = publication
                    launch("output_unpublish", lambda sid=sid: participant.unpublish_track(sid), cleanup)
        if session:
            # interrupt() is documented to raise before startup completes;
            # aclose() and the synchronous media fence still apply in that state.
            if self.session_started:
                launch("interrupt", lambda: session.interrupt(force=True), cleanup)
            launch("session_close", session.aclose, cleanup)
        if model:
            launch("model_close", model.aclose, cleanup)
        if microphones:
            launch("microphone_close", microphones.aclose, cleanup)
        cleanup_ok = await bounded(cleanup, 1.0)
        for task in transport + cleanup:
            if not task.done():
                self.failures.add(task.get_name())
        success = transport_ok and cleanup_ok and not self.failures
        if success:
            self.session = self.model = self.microphones = self.http = None
            self.session_started = False
            self.cleanup_tasks.clear()
            self.output_publications.clear()
        else:
            self.failures.add("closure_uncertain")
            self.failed.set()
            logging.getLogger("macro.voice").error("voice cleanup incomplete: %s", ",".join(sorted(self.failures)))
        return success

    async def aclose(self):
        # No application lock: a cancellation-resistant start cannot block close.
        if self.closing_task is None:
            self.closing_task = asyncio.create_task(self._close_resources())
        task = self.closing_task
        result = await asyncio.shield(task)
        if result:
            self.observed = "stopped"
            if self.closing_task is task:
                self.closing_task = None
        return result


def metadata(raw):
    value = json.loads(raw)
    # Validation prevents arbitrary path input and accidental automatic dispatch.
    call_id = str(uuid.UUID(value["callId"]))
    generation = str(uuid.UUID(value["generation"]))
    return call_id, generation


async def on_request(req: JobRequest):
    try:
        config = Config.from_env()
        _, generation = metadata(req.job.metadata)
        if req.agent_name != config.agent_name or not req.job.dispatch_id:
            raise ValueError("explicit dispatch required")
    except (ValueError, KeyError, TypeError):
        await req.reject(terminate=True)
        return
    await req.accept(name="KI", identity=f"bot|{generation}", attributes={"macro.program": "bot", "macro.voice.role": "speaking", "macro.voice.generation": generation})


server = AgentServer(num_idle_processes=0, port=0, load_fnc=lambda _: 0.0, max_retry=1,
                     job_executor_type=JobExecutorType.PROCESS)


@server.rtc_session(agent_name="macro-voice", on_request=on_request)
async def entrypoint(ctx: JobContext):
    install_private_logging()
    value = json.loads(ctx.job.metadata)
    carrier = {}
    if isinstance(value.get("traceparent"), str):
        carrier["traceparent"] = value["traceparent"]
    parent = TraceContextTextMapPropagator().extract(carrier)
    with trace.get_tracer("macro.voice").start_as_current_span("voice.worker", context=parent, record_exception=False, set_status_on_exception=False) as span:
        _, generation = metadata(ctx.job.metadata)
        span.set_attribute("voice.generation", generation)
        try:
            await run_voice(ctx)
        except Exception:
            span.set_attribute("voice.outcome", "error")
            span.set_status(trace.Status(trace.StatusCode.ERROR))
            raise


def terminate_uncertain_job(ctx):
    # Never signal another process or terminate a shared/thread executor. The
    # server explicitly uses a dedicated SDK subprocess for every owned job.
    proc = getattr(ctx, "proc", None)
    if (proc is not None and proc.executor_type == JobExecutorType.PROCESS
            and proc.pid == os.getpid() and mp.parent_process() is not None):
        os._exit(1)
    return False


POLL_INTERVAL = 0.25


async def run_voice(ctx: JobContext):
    install_private_logging()
    config = Config.from_env()
    call_id, generation = metadata(ctx.job.metadata)
    controller = Controller(config, call_id, generation, str(uuid.uuid4()), ctx.job.dispatch_id)
    voice = Voice(ctx.room, config)
    stopped = asyncio.Event()
    lease_changed = asyncio.Event()
    changed = asyncio.Event()
    connected = asyncio.Event()
    requests = asyncio.Lock()
    tasks = set()
    cleanup_task = None
    control = None
    claimed = False
    terminal = False
    revision = 0
    deadline = lease_deadline = 0.0

    def stop():
        nonlocal terminal
        terminal = True
        voice.fence(terminal=True)
        stopped.set()
        changed.set()

    def signature(value):
        return (value.version, value.desired, value.muted, value.humans)

    async def refresh():
        nonlocal control, lease_deadline, deadline, revision
        async with requests:
            if terminal:
                raise RuntimeError("voice generation inactive")
            started = time.monotonic()
            updated = await controller.request("heartbeat", voice.observed)
            now = time.monotonic()
            if (terminal or updated.generation != generation or updated.room != ctx.job.room.name
                    or updated.identity != f"bot|{generation}" or updated.desired == "removed"
                    or not updated.humans or updated.version < control.version
                    or now >= min(lease_deadline, started + updated.lease_seconds, deadline,
                               started + updated.expires_in_seconds) - CLEANUP_MARGIN):
                if (updated.generation == generation and updated.room == ctx.job.room.name
                        and updated.identity == f"bot|{generation}" and updated.version >= control.version):
                    control = updated
                stop()
                raise RuntimeError("voice generation inactive")
            # A fresh DB-relative duration may only shorten this generation's
            # original hard fence. Pause/resume never starts a new duration.
            deadline = min(deadline, started + updated.expires_in_seconds)
            lease_deadline = started + updated.lease_seconds
            lease_changed.set()
            if signature(updated) != signature(control):
                revision += 1
                voice.fence()
                changed.set()
            control = updated
            return updated

    async def cleanup():
        safe = joined = False
        stop()
        for task in tasks:
            task.cancel()
        try:
            # Teardown is independent of application cancellation acknowledgement.
            # The voice close stages have a combined 1.5s wait budget.
            closure = asyncio.create_task(voice.aclose())
            safe = await bounded([closure], 1.6)
            safe = safe and closure.result() is True
            joined = await bounded(tasks, 0.2, settled=True)
            if claimed and safe and joined:
                try:
                    controller.version = control.version
                    release = asyncio.create_task(controller.request("release", "error" if voice.failed.is_set() else "stopped"))
                    await bounded([release], 0.4)
                except Exception:
                    pass
            # Uncertain cleanup deliberately sends no release: current API release
            # frees the lease even for error. Let its monotonic fence expire.
        finally:
            try:
                await bounded([asyncio.create_task(controller.aclose())], 0.2)
            finally:
                # Only this job/participant is terminated; never delete the room.
                try:
                    ctx.shutdown(reason="voice session stopped" if safe and joined else "voice cleanup uncertain")
                finally:
                    if not safe or not joined:
                        terminate_uncertain_job(ctx)

    async def shutdown():
        nonlocal cleanup_task
        if cleanup_task is None:
            cleanup_task = asyncio.create_task(cleanup())
        await asyncio.shield(cleanup_task)

    ctx.add_shutdown_callback(shutdown)
    try:
        started = time.monotonic()
        control = await controller.request("claim")
        deadline = started + min(config.max_seconds, control.expires_in_seconds)
        lease_deadline = started + control.lease_seconds
        if (control.generation != generation or control.room != ctx.job.room.name
                or control.identity != f"bot|{generation}" or control.desired == "removed"
                or not control.humans or time.monotonic() >= min(deadline, lease_deadline) - CLEANUP_MARGIN):
            raise RuntimeError("voice generation inactive")
        claimed = True

        async def watchdog():
            while not terminal:
                lease_changed.clear()
                remaining = min(deadline, lease_deadline) - CLEANUP_MARGIN - time.monotonic()
                if remaining <= 0:
                    stop()
                    return
                try:
                    await asyncio.wait_for(lease_changed.wait(), remaining)
                except asyncio.TimeoutError:
                    stop()
                    return

        async def poll():
            while not terminal:
                await refresh()
                try:
                    await asyncio.wait_for(stopped.wait(), POLL_INTERVAL)
                except asyncio.TimeoutError:
                    pass

        async def connect():
            await ctx.connect(auto_subscribe=AutoSubscribe.SUBSCRIBE_NONE)
            if terminal:
                return
            await refresh()
            @ctx.room.on("participant_disconnected")
            def departed(participant):
                if not any(p.identity in control.humans and p.kind == rtc.ParticipantKind.PARTICIPANT_KIND_STANDARD
                           for p in ctx.room.remote_participants.values()):
                    stop()
            @ctx.room.on("disconnected")
            def disconnected(*args):
                stop()
            connected.set()
            changed.set()
            await stopped.wait()

        async def applications():
            await connected.wait()
            current = None
            while not terminal:
                await changed.wait()
                changed.clear()
                if current and not current.done():
                    current.cancel()
                elif current and not current.cancelled():
                    current.result()
                expected = revision
                epoch = voice.epoch
                selected = control
                async def apply(selected=selected, expected=expected, epoch=epoch):
                    if not await voice.aclose():
                        stop()
                        return
                    # Closing increments the voice fence; bind after it completes.
                    epoch = voice.epoch
                    async def authorize():
                        latest = await refresh()
                        if terminal or expected != revision:
                            raise asyncio.CancelledError
                        if not any(p.identity in latest.humans and p.kind == rtc.ParticipantKind.PARTICIPANT_KIND_STANDARD
                                   for p in ctx.room.remote_participants.values()):
                            stop()
                            raise RuntimeError("voice humans absent")
                        return latest
                    if terminal or expected != revision:
                        return
                    await voice.apply(selected, authorize=authorize, epoch=epoch)
                    if not terminal and expected == revision:
                        controller.version = selected.version
                current = asyncio.create_task(apply())
                tasks.add(current)
                def completed(task):
                    if not task.cancelled() and task.exception() is not None:
                        stop()
                current.add_done_callback(completed)

        tasks.update(asyncio.create_task(fn()) for fn in (watchdog, poll, connect, applications, stopped.wait, voice.failed.wait))
        done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for task in done:
            if not task.cancelled():
                task.result()
    finally:
        await shutdown()


if __name__ == "__main__":
    # No console mode: that mode can record audio and bypass room admission.
    import sys
    if "console" in sys.argv or "--record" in sys.argv:
        raise SystemExit("voice console recording is disabled")
    Config.from_env()
    cli.run_app(server)

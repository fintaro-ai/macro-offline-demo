"""One explicitly dispatched, fenced realtime voice session per call generation."""
import asyncio
import json
import logging
import os
import time
import uuid

# Enforce the SDK's documented privacy controls before it adopts any exporter.
os.environ["LIVEKIT_TELEMETRY_ALLOW_PII"] = "false"
os.environ["OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT"] = "false"

import aiohttp
from livekit import rtc
from livekit.agents import Agent, AgentServer, AgentSession, AutoSubscribe, JobContext, JobRequest, cli
from livekit.agents import APIConnectOptions
from livekit.agents.voice import room_io
from livekit.agents.telemetry import gen_ai, set_tracer_provider
from livekit.plugins.openai import realtime
from opentelemetry import trace
from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator

from audio import Microphones, MixerInput
from config import Config
from control import Controller

CLEANUP_MARGIN = 3.0
# SDK defaults permit message capture even with no exporter configured.
gen_ai.set_capture_content(False)
set_tracer_provider(trace.get_tracer_provider(), allow_pii=False)


class PrivateSDKLogs(logging.Filter):
    """Provider exceptions may contain complete raw events, including audio/text."""
    def filter(self, record):
        if record.name.startswith(("livekit", "openai", "aiohttp", "httpx", "httpcore")):
            record.msg = "voice SDK diagnostic suppressed"
            record.args = ()
            record.exc_info = None
            record.exc_text = None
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


class Voice:
    def __init__(self, room, config):
        self.room = room
        self.config = config
        self.session = None
        self.model = None
        self.microphones = None
        self.http = None
        self.observed = "connecting"
        self.failed = asyncio.Event()
        self.lock = asyncio.Lock()
        self.closing_task = None

    async def apply(self, control):
        async with self.lock:
            if control.desired != "running" or control.muted:
                await self._close()
                self.observed = "paused"
                return
            if self.session:
                self.microphones.reconcile(control.humans)
                return
            self.http = aiohttp.ClientSession(trust_env=False)
            self.model = realtime.RealtimeModel(
                base_url=self.config.base_url, api_key=self.config.key, model=self.config.model,
                input_audio_transcription=None, tracing=None,
                http_session=self.http, max_session_duration=None,
                conn_options=APIConnectOptions(max_retry=0, timeout=5, liveness_timeout=5),
            )
            self.session = AgentSession(llm=self.model, turn_detection="realtime_llm", user_away_timeout=None)
            @self.session.on("error")
            def error(event):
                if self.session is current_session and not event.error.recoverable:
                    self.failed.set()

            current_session = self.session
            @self.session.on("close")
            def session_closed(event):
                if self.session is current_session:
                    self.failed.set()

            self.microphones = Microphones(self.room, control.humans)
            self.session.input.audio = MixerInput(self.microphones.mixer)

            @self.session.on("agent_state_changed")
            def state(event):
                if self.session is current_session:
                    self.observed = "speaking" if event.new_state == "speaking" else "listening"

            await self.session.start(
                Agent(instructions="You are the call's AI participant. Reply briefly when addressed. Do not claim named speaker attribution."),
                room=self.room, record=False, session_host=False,
                room_options=room_io.RoomOptions(
                    audio_input=False, audio_output=True, text_input=False, text_output=False,
                    close_on_disconnect=False, delete_room_on_close=False,
                ),
            )
            self.observed = "listening"

    async def _close(self):
        # Cancellation of control application must not orphan teardown resources.
        # Shutdown joins this same bounded task before acknowledging release.
        if self.closing_task is None:
            self.closing_task = asyncio.create_task(self._close_resources())
        try:
            await asyncio.shield(self.closing_task)
        finally:
            if self.closing_task.done():
                self.closing_task = None

    async def _close_resources(self):
        session, model, microphones, http = self.session, self.model, self.microphones, self.http
        self.session = self.model = self.microphones = self.http = None
        # Disable/clear local media synchronously, then close transport before waiting
        # for SDK bookkeeping. The independent watchdog reserves cleanup time.
        if session:
            session.input.set_audio_enabled(False)
            session.output.set_audio_enabled(False)
            if session.output.audio:
                session.output.audio.clear_buffer()
        if http:
            try:
                async with asyncio.timeout(0.5):
                    if http.connector is not None:
                        await http.connector.close(abort_ssl=True)
                    await http.close()
            except Exception:
                self.failed.set()
        if session:
            try:
                async with asyncio.timeout(0.5):
                    await session.interrupt(force=True)
            except Exception:
                pass
        cleanup = []
        if model:
            cleanup.append(model.aclose())
        if session:
            cleanup.append(session.aclose())
        if microphones:
            cleanup.append(microphones.aclose())
        try:
            async with asyncio.timeout(1.0):
                await asyncio.gather(*cleanup, return_exceptions=True)
        except asyncio.TimeoutError:
            # Provider transport and outbound media are already closed above.
            pass

    async def aclose(self):
        async with self.lock:
            await self._close()
            self.observed = "stopped"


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


server = AgentServer(num_idle_processes=0, port=0, load_fnc=lambda _: 0.0, max_retry=1)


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


async def run_voice(ctx: JobContext):
    install_private_logging()
    config = Config.from_env()
    call_id, generation = metadata(ctx.job.metadata)
    controller = Controller(config, call_id, generation, str(uuid.uuid4()), ctx.job.dispatch_id)
    voice = Voice(ctx.room, config)
    stopped = asyncio.Event()
    lease_changed = asyncio.Event()
    closed = False
    tasks = set()
    ttl_start = time.monotonic()
    control = None

    async def shutdown():
        nonlocal closed
        if closed:
            return
        closed = True
        stopped.set()
        for task in tasks:
            if task is not asyncio.current_task():
                task.cancel()
        await asyncio.gather(*(task for task in tasks if task is not asyncio.current_task()), return_exceptions=True)
        try:
            await voice.aclose()
        finally:
            try:
                if control is not None:
                    controller.version = control.version
                await controller.request("release", "error" if voice.failed.is_set() else "stopped")
            except Exception:
                pass
            await controller.aclose()

    ctx.add_shutdown_callback(shutdown)
    try:
        control = await controller.request("claim")
        if control.generation != generation or control.room != ctx.job.room.name or control.identity != f"bot|{generation}":
            raise RuntimeError("voice generation mismatch")
        deadline = ttl_start + min(config.max_seconds, control.expires_in_seconds)
        lease_deadline = ttl_start + control.lease_seconds
        if control.desired == "removed" or not control.humans or time.monotonic() >= min(deadline, lease_deadline) - CLEANUP_MARGIN:
            raise RuntimeError("voice generation inactive")

        async def watchdog():
            # Independent of connect, provider startup, renewal and application of controls.
            # A slow HTTP response cannot extend the previous lease retroactively.
            while True:
                lease_changed.clear()
                remaining = min(deadline, lease_deadline) - CLEANUP_MARGIN - time.monotonic()
                if remaining <= 0:
                    return
                try:
                    await asyncio.wait_for(lease_changed.wait(), timeout=remaining)
                except asyncio.TimeoutError:
                    return

        async def run():
            nonlocal control, lease_deadline, deadline
            await ctx.connect(auto_subscribe=AutoSubscribe.SUBSCRIBE_NONE)

            @ctx.room.on("participant_disconnected")
            def departed(participant):
                if not any(p.identity in control.humans and p.kind == rtc.ParticipantKind.PARTICIPANT_KIND_STANDARD
                           for p in ctx.room.remote_participants.values()):
                    stopped.set()

            @ctx.room.on("disconnected")
            def disconnected(*args):
                stopped.set()

            if not any(p.identity in control.humans and p.kind == rtc.ParticipantKind.PARTICIPANT_KIND_STANDARD
                       for p in ctx.room.remote_participants.values()):
                return

            with trace.get_tracer("macro.voice").start_as_current_span("voice.session", record_exception=False, set_status_on_exception=False) as span:
                span.set_attribute("voice.generation", generation)
                await voice.apply(control)
                controller.version = control.version
                while not stopped.is_set():
                    try:
                        await asyncio.wait_for(stopped.wait(), timeout=1.0)
                        return
                    except asyncio.TimeoutError:
                        pass
                    started = time.monotonic()
                    updated = await controller.request("heartbeat", voice.observed)
                    if updated.generation == generation and updated.desired == "removed":
                        control = updated
                        return
                    if (updated.generation != generation or updated.room != control.room
                            or updated.identity != control.identity or updated.desired == "removed"
                            or time.monotonic() >= min(lease_deadline, started + updated.lease_seconds, started + updated.expires_in_seconds, deadline) - CLEANUP_MARGIN):
                        return
                    deadline = min(deadline, started + updated.expires_in_seconds)
                    lease_deadline = started + updated.lease_seconds
                    lease_changed.set()
                    control = updated
                    if not control.humans:
                        return
                    await voice.apply(control)
                    controller.version = control.version
                span.set_attribute("voice.outcome", "stopped")

        tasks.update((asyncio.create_task(run()), asyncio.create_task(watchdog()), asyncio.create_task(stopped.wait()), asyncio.create_task(voice.failed.wait())))
        done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for task in done:
            task.result()
    finally:
        await shutdown()
        ctx.shutdown(reason="voice session stopped")


if __name__ == "__main__":
    # No console mode: that mode can record audio and bypass room admission.
    import sys
    if "console" in sys.argv or "--record" in sys.argv:
        raise SystemExit("voice console recording is disabled")
    Config.from_env()
    cli.run_app(server)

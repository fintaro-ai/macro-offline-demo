"""One explicitly dispatched, fenced realtime voice session per call generation."""
import asyncio
import json
import logging
import multiprocessing as mp
import os
import time
import uuid

from handoff import reject_signing_environment, trace_headers
from privacy import PrivateSDKLogs, install_private_logging

reject_signing_environment()

# Enforce the SDK's documented privacy controls before it adopts any exporter.
os.environ["LIVEKIT_TELEMETRY_ALLOW_PII"] = "false"
os.environ["OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT"] = "false"

import aiohttp
from livekit.agents import Agent, AgentSession, JobExecutorType
from livekit.agents import APIConnectOptions, APIError
from livekit.agents.telemetry import gen_ai, set_tracer_provider
from livekit.plugins.openai import realtime
from opentelemetry import trace
from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator

from vccli_media import VccliMedia
from config import Config
from control import Controller
from lifecycle import bounded

CLEANUP_MARGIN = 3.0
# SDK defaults permit message capture even with no exporter configured.
gen_ai.set_capture_content(False)
set_tracer_provider(trace.get_tracer_provider(), allow_pii=False)


class ProviderSocket:
    """Join the owned public WebSocket close even if an SDK caller is cancelled."""
    def __init__(self, socket):
        self.socket = socket
        self.close_task = None

    def __getattr__(self, name):
        return getattr(self.socket, name)

    async def close(self, *args, **kwargs):
        first = self.close_task is None
        if first:
            self.close_task = asyncio.create_task(
                self.socket.close(*args, **kwargs), name="provider_websocket_close")
        try:
            result = await asyncio.shield(self.close_task)
        except asyncio.CancelledError:
            # The SDK cancels its sender when its receiver sees CLOSING. Keep
            # the separate close operation alive until ACK or the owner's
            # existing bounded HTTP/connector shutdown ends the transport.
            await asyncio.shield(self.close_task)
            raise
        return result if first else False


class ProviderHTTP:
    """Public aiohttp transport ownership; no SDK task or socket internals."""
    def __init__(self):
        self.http = aiohttp.ClientSession(trust_env=False)
        self.sockets = set()

    def __getattr__(self, name):
        return getattr(self.http, name)

    async def ws_connect(self, *args, **kwargs):
        socket = ProviderSocket(await self.http.ws_connect(*args, **kwargs))
        self.sockets.add(socket)
        return socket

    async def close(self):
        await self.http.close()
        tasks = [socket.close_task for socket in self.sockets if socket.close_task is not None]
        if tasks:
            await asyncio.gather(*tasks)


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
    def __init__(self, room, config, grant=None):
        self.room = None
        self.grant = grant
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
        self.provider_closing = False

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
                return
            # The caller performs a fresh authenticated request here, after RTC
            # connect and directly before allocating any provider resources.
            if authorize is not None:
                control = await authorize()
            if self.terminal or epoch != self.epoch or control.desired != "running" or control.muted:
                return
            try:
                self.microphones = VccliMedia(self.config, self.failed, self.interrupt_provider)
                await self.microphones.start(control, await self.grant(control))
                if self.terminal or epoch != self.epoch:
                    self.microphones.fence()
                    return
                await self.start_provider(epoch)
            except Exception:
                # Admission/authorizer failures happen above this provider-only
                # section and must not be mislabeled as provider errors.
                self.failed.set()
                raise

    async def start_provider(self, epoch):
        self.http = ProviderHTTP()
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
            if self.session is current_session and self.closing_task is None and not self.provider_closing and not event.error.recoverable:
                self.failed.set()

        @current_session.on("close")
        def session_closed(event):
            if self.session is current_session and self.closing_task is None and not self.provider_closing:
                self.failed.set()

        current_session.input.audio = self.microphones.input
        current_session.output.audio = self.microphones.output

        @current_session.on("agent_state_changed")
        def state(event):
            if self.session is current_session and epoch == self.epoch and not self.terminal:
                self.observed = "speaking" if event.new_state == "speaking" else "listening"

        try:
            await current_session.start(
                Agent(instructions="You are the call's AI participant. Reply briefly when addressed. Do not claim named speaker attribution."),
                record=False, session_host=False,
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

    async def interrupt_provider(self):
        # Close transport and SDK context before native clear. Only the anchor
        # survives; no second provider or SFU session overlaps the old one.
        epoch, media = self.epoch, self.microphones
        if self.model is None or self.terminal or self.closing_task is not None:
            raise RuntimeError("voice provider unavailable")
        self.provider_closing = True
        try:
            if not await self._close_resources(keep_media=True) or self.failed.is_set():
                raise RuntimeError("voice provider cleanup unconfirmed")
        finally:
            self.provider_closing = False
        async def resume():
            if self.terminal or epoch != self.epoch or self.microphones is not media or media.closed:
                raise RuntimeError("voice provider fenced")
            await self.start_provider(epoch)
        return resume

    async def _close_resources(self, keep_media=False):
        # Keep every handle until closure is confirmed. A timeout is uncertainty,
        # never evidence that capacity can safely be released.
        if keep_media:
            if isinstance(self.model, ProviderModel):
                self._attempt("provider_fence", self.model.fence)
            if self.session:
                self._attempt("input_disable", lambda: self.session.input.set_audio_enabled(False))
                self._attempt("output_disable", lambda: self.session.output.set_audio_enabled(False))
        else:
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
        if session:
            # interrupt() is documented to raise before startup completes;
            # aclose() and the synchronous media fence still apply in that state.
            if self.session_started:
                launch("interrupt", lambda: session.interrupt(force=True), cleanup)
            launch("session_close", session.aclose, cleanup)
        if model:
            launch("model_close", model.aclose, cleanup)
        if microphones and not keep_media:
            launch("microphone_close", microphones.aclose, cleanup)
        cleanup_ok = await bounded(cleanup, 1.0)
        for task in transport + cleanup:
            if not task.done():
                self.failures.add(task.get_name())
        success = transport_ok and cleanup_ok and not self.failures
        if success:
            self.session = self.model = self.http = None
            if not keep_media:
                self.microphones = None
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


async def entrypoint(ctx):
    install_private_logging()
    value = json.loads(ctx.job.metadata)
    carrier = trace_headers({"traceparent": value.get("traceparent", "")})
    parent = TraceContextTextMapPropagator().extract(carrier) if carrier else None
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
    # The public executor is a dedicated independently launched process. Legacy
    # SDK fixture contexts can only terminate their own multiprocessing child.
    if getattr(ctx, "isolated_executor", False):
        os._exit(1)
    proc = getattr(ctx, "proc", None)
    if (proc is not None and proc.executor_type == JobExecutorType.PROCESS
            and proc.pid == os.getpid() and mp.parent_process() is not None):
        os._exit(1)
    return False


POLL_INTERVAL = 0.25


async def run_voice(ctx):
    install_private_logging()
    config = getattr(ctx, "voice_config", None) or Config.from_env()
    call_id, generation = metadata(ctx.job.metadata)
    binding = getattr(config, "owner_binding", None)
    if binding is not None:
        from handoff import Identity
        if Identity.from_job(ctx.job, config.agent_name) != binding.identity:
            raise ValueError("bound owner job mismatch")
    controller = Controller(config, call_id, generation, str(uuid.uuid4()), ctx.job.dispatch_id)
    if binding is not None:
        controller.owner_token = ctx.owner_token
        ctx.owner_token = None
    voice = Voice(None, config, controller.grant)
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

    if hasattr(ctx, "add_revoke_callback"):
        ctx.add_revoke_callback(stop)

    def signature(value):
        return (value.version, value.desired, value.muted, value.humans)

    async def refresh():
        nonlocal control, lease_deadline, deadline, revision
        async with requests:
            if terminal or (hasattr(ctx, "bridge_lost") and ctx.bridge_lost.is_set()):
                raise RuntimeError("voice generation inactive")
            started = time.monotonic()
            updated = await controller.request("heartbeat", voice.observed)
            now = time.monotonic()
            if (terminal or (hasattr(ctx, "bridge_lost") and ctx.bridge_lost.is_set())
                    or updated.generation != generation or updated.room != ctx.job.room.name
                    or updated.identity != control.identity or updated.desired == "removed"
                    or not updated.humans or updated.version < control.version
                    or now >= min(lease_deadline, started + updated.lease_seconds, deadline,
                               started + updated.expires_in_seconds) - CLEANUP_MARGIN):
                if (updated.generation == generation and updated.room == ctx.job.room.name
                        and updated.identity == control.identity and updated.version >= control.version):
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
                    ctx.cleanup_confirmed = safe and joined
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
        if hasattr(ctx, "bridge_lost") and ctx.bridge_lost.is_set():
            raise RuntimeError("voice generation inactive")
        started = time.monotonic()
        control = await controller.request("claim")
        deadline = started + min(config.max_seconds, control.expires_in_seconds)
        lease_deadline = started + control.lease_seconds
        if ((hasattr(ctx, "bridge_lost") and ctx.bridge_lost.is_set())
                or control.generation != generation or control.room != ctx.job.room.name
                or not control.identity.startswith("vcd-") or control.desired == "removed"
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
            # The dispatch owns control only; vcd alone connects to the SFU.
            await refresh()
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

        async def renew_media():
            while not terminal:
                try:
                    await asyncio.wait_for(stopped.wait(), 1.0)
                except asyncio.TimeoutError:
                    pass
                media = voice.microphones
                selected = control
                if media and not media.closed and voice.session_started:
                    grant = await controller.grant(selected)
                    if terminal or selected is not control or media is not voice.microphones:
                        continue
                    await media.renew(selected, grant)

        async def bridge_loss():
            await ctx.bridge_lost.wait()
            stop()

        if hasattr(ctx, "bridge_lost"):
            tasks.add(asyncio.create_task(bridge_loss()))
        tasks.update(asyncio.create_task(fn()) for fn in (watchdog, poll, connect, applications, renew_media, stopped.wait, voice.failed.wait))
        done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for task in done:
            if not task.cancelled():
                task.result()
    finally:
        await shutdown()


if __name__ == "__main__":
    raise SystemExit("choose backend_registrar.py or executor.py explicitly")

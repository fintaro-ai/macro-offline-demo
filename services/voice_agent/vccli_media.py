"""One vcd participant via existing CLI pipes; no direct worker RTC connection."""
import asyncio
import base64
import hashlib
import json
import os
import signal
import time

from livekit import rtc
from livekit.agents.voice import io
from opentelemetry import trace


from owner_session import owner_proof

def validate_grant(value, control, owner, now=None):
    """Defense in depth only: backend and SFU verify signatures, not this decode."""
    now = time.time() if now is None else now
    policy = value.get("policyVersion")
    identity = value.get("botIdentity", "")
    prefix = "vcd-" + hashlib.sha256(owner.encode()).hexdigest() + "-"
    if (policy != 1 or value.get("generation") != control.generation
            or value.get("controlVersion") != control.version
            or value.get("roomName") != control.room or identity != control.identity
            or frozenset(value.get("humanIdentities", ())) != control.humans
            or not control.humans or control.desired != "running" or control.muted
            or not identity.startswith(prefix)):
        raise ValueError("voice room grant mismatch")
    import uuid
    nonce = uuid.UUID(identity[len(prefix):])
    if nonce.version != 4 or str(nonce) != identity[len(prefix):]:
        raise ValueError("invalid voice identity")
    address = value.get("address", "").split("/")
    if len(address) != 3 or address[0] != "livekit" or address[2] != control.room:
        raise ValueError("voice room address mismatch")
    token = value.get("token", "")
    if not isinstance(token, str) or len(token) > 16384:
        raise ValueError("invalid voice room grant")
    try:
        payload = token.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        video = claims["video"]
        if (claims["sub"] != identity or not now < claims["exp"] < now + 300
                or claims["exp"] > now + min(float(value["leaseSeconds"]), float(value["expiresInSeconds"]))
                or claims.get("nbf", 0) > now or video.get("room") != control.room
                or any(video.get(k) is not True for k in ("roomJoin", "canPublish", "canSubscribe"))
                or any(video.get(k) for k in ("roomAdmin", "roomCreate", "roomList", "roomRecord", "canPublishData"))
                or video.get("canPublishSources") != ["microphone"] or claims.get("sip")):
            raise ValueError
    except (ValueError, KeyError, IndexError, TypeError):
        raise ValueError("invalid voice room grant") from None
    return token


def check_policy(event, control, address=None, sid=None):
    expected = {"version": 1, "generation": control.generation,
                "controlVersion": control.version, "identity": control.identity,
                "humanIdentities": sorted(control.humans)}
    policy, caps = event.get("voicePolicy"), event.get("caps", {})
    if not isinstance(policy, dict):
        raise RuntimeError("vcd source and lease policy unavailable")
    # Unknown fields are allowed; all five defined fields and capability values
    # are checked. A binary version is never evidence of feature support.
    if (event.get("op") != "joined"
            or not isinstance(event.get("req"), str) or not event["req"]
            or not isinstance(event.get("sid"), str) or not event["sid"]
            or not isinstance(caps, dict)
            or type(policy.get("version")) is not int
            or type(policy.get("controlVersion")) is not int
            or (sid is not None and event["sid"] != sid)
            or (address is not None and event.get("addr") != address)
            or type(caps.get("macroVoice")) is not int or caps["macroVoice"] != 1
            or type(caps.get("fencedLeave")) is not int or caps["fencedLeave"] != 1
            or caps.get("outputClear") != "native-source-v1"
            or any(policy.get(k) != v for k, v in expected.items() if k != "humanIdentities")
            or not isinstance(policy.get("humanIdentities"), list)
            or sorted(policy["humanIdentities"]) != expected["humanIdentities"]):
        raise RuntimeError("vcd source and lease policy mismatch")


def check_receipt(event, op, sid, fence):
    # The trusted CLI correlates its wire request before emitting this single
    # receipt. Keep that correlation and the original SID/fence at this boundary.
    if (event.get("op") != op
            or not isinstance(event.get("req"), str) or not event["req"]
            or not isinstance(event.get("sid"), str) or not event["sid"]
            or (sid is not None and event.get("sid") != sid)
            or event.get("voiceFence") != fence
            or (op == "output-cleared" and
                (event.get("scope") != "native-source" or event.get("maxWaitMs") != 100))):
        raise RuntimeError("vcd cleanup unconfirmed")


class PipeInput(io.AudioInput):
    def __init__(self, media):
        super().__init__(label="vcd authorized microphones")
        self.media = media
        self.attached = False

    def on_attached(self):
        self.attached = True

    def on_detached(self):
        self.attached = False
        self.media.fence()

    async def __anext__(self):
        while self.attached and not self.media.closed:
            frame = await self.media.frames.get()
            if frame is None or self.media.closed:
                break
            return frame
        raise StopAsyncIteration


class PipeOutput(io.AudioOutput):
    def __init__(self, media):
        super().__init__(label="vcd microphone pipe", sample_rate=24000,
                         capabilities=io.AudioOutputCapabilities(pause=False))
        self.media = media
        self.resampler = rtc.AudioResampler(24000, 48000, num_channels=1)
        self.pending = bytearray()
        self.duration = 0.0
        self.payload_samples = self.padding_samples = self.input_samples = 0
        self.last_payload_samples = self.last_padding_samples = 0
        self.total_payload_samples = self.total_padding_samples = 0
        self.total_input_samples = self.total_discarded_samples = 0
        self.accepted_samples = self.accepted_padding_samples = 0
        self.total_drained_samples = self.total_drained_padding_samples = 0
        self.total_unconfirmed_samples = self.total_unconfirmed_padding_samples = 0
        self.capturing = False
        self.capture_lock = asyncio.Lock()
        self.capture_busy = False
        self.serial = 0
        # Capacity one: no successor segment is admitted until this drain ends.
        # Repeated synchronous flush calls cannot build a task or PCM queue.
        self.drain_task = None

    def current(self, epoch, serial):
        return (not self.media.closed and epoch == self.media.media_epoch
                and serial == self.serial)

    async def capture_frame(self, frame):
        epoch, serial = self.media.media_epoch, self.serial
        # The SDK awaits captures sequentially. Reject concurrent callers rather
        # than retaining an unbounded set of provider frames behind the lock.
        if self.capture_busy:
            self.media.fail()
            raise RuntimeError("concurrent provider PCM capture")
        self.capture_busy = True
        try:
            await self.media.ready.wait()
            while self.current(epoch, serial):
                draining = self.drain_task
                if draining is not None:
                    try:
                        await asyncio.shield(draining)
                    except asyncio.CancelledError:
                        # Reset retires the one drain but retains its slot until
                        # cancellation settles; caller cancellation stays fatal.
                        if not draining.cancelled() or asyncio.current_task().cancelling():
                            raise
                    if draining is self.drain_task and draining.done():
                        self.drain_task = None
                async with self.capture_lock:
                    if not self.current(epoch, serial):
                        return
                    # A flush may have sealed the segment while this caller
                    # waited for the previous capture's pipe drain.
                    if self.drain_task is not None:
                        continue
                    if (frame.sample_rate != 24000 or frame.num_channels != 1
                            or frame.samples_per_channel <= 0):
                        raise RuntimeError("invalid provider PCM")
                    await super().capture_frame(frame)
                    self.capturing = True
                    self.input_samples += frame.samples_per_channel
                    self.total_input_samples += frame.samples_per_channel
                    # Deltas are not fixed-duration frames. Retain no queued
                    # delta and feed/drain at most 100 ms of input at a time.
                    data = frame.data.cast("B")
                    for start in range(0, len(data), 4800):
                        if not self.current(epoch, serial):
                            return
                        chunk = data[start:start + 4800]
                        bounded = rtc.AudioFrame(chunk, 24000, 1, len(chunk) // 2)
                        for converted in self.resampler.push(bounded):
                            self.pending.extend(converted.data.cast("B"))
                        await self.drain_packets(epoch, serial)
                    return
        except asyncio.CancelledError:
            # The SDK cancels its forwarding task before its finally block
            # calls clear_buffer(). Retire this output epoch synchronously so
            # the partial delta cannot look complete, but preserve the human
            # input/provider session while the bounded native clear runs.
            if self.current(epoch, serial):
                self.media.interrupt()
            raise
        except BaseException:
            if self.current(epoch, serial):
                self.media.fail()
            raise

        finally:
            self.capture_busy = False

    async def drain_packets(self, epoch, serial, final=False):
        while self.current(epoch, serial) and (len(self.pending) >= 1920 or (final and self.pending)):
            size = min(len(self.pending), 1920)
            padding = (1920 - size) // 2
            packet = bytes(self.pending[:size]) + bytes(padding * 2)
            # Submission and drain are separate boundaries. Clear can run after
            # stdin.write accepted bytes (even after the child consumed them),
            # while drain is still suspended. Those bytes are not discarded.
            def accepted():
                if not self.current(epoch, serial):
                    return
                first = self.accepted_samples == 0
                self.accepted_samples += size // 2
                self.accepted_padding_samples += padding
                self.total_payload_samples += size // 2
                self.total_padding_samples += padding
                if first:
                    # The pinned SDK uses this event to enter speaking and
                    # drive interruption/AEC state. This is pipe acceptance,
                    # not proof of receiver playout.
                    self.on_playback_started(created_at=time.time())
                    if self.media.on_output_started is not None:
                        self.media.on_output_started()
            await self.media.write(packet, epoch=epoch, on_accepted=accepted,
                                   authorized=lambda: self.current(epoch, serial))
            if not self.current(epoch, serial):
                return
            del self.pending[:size]
            self.payload_samples += size // 2
            self.padding_samples += padding
            self.total_drained_samples += size // 2
            self.total_drained_padding_samples += padding
            self.duration = self.payload_samples / 48000

    def flush(self):
        super().flush()
        if not self.capturing or not self.current(self.media.media_epoch, self.serial):
            return
        self.capturing = False
        epoch, serial = self.media.media_epoch, self.serial
        self.drain_task = self.media.task(self.finish_segment(epoch, serial), media=True)
        def finished(task):
            # Includes cancellation before the coroutine's first instruction.
            if task.cancelled() and self.current(epoch, serial):
                self.media.fail()
            if task is self.drain_task:
                self.drain_task = None
        self.drain_task.add_done_callback(finished)

    async def finish_segment(self, epoch, serial):
        with trace.get_tracer("macro.voice").start_as_current_span(
                "voice.output.flush", record_exception=False, set_status_on_exception=False) as span:
            span.set_attribute("voice.media.epoch", epoch)
            span.set_attribute("voice.output.segment", self.captured_playout_segments)
            try:
                async with asyncio.timeout(.5), self.capture_lock:
                    if not self.current(epoch, serial):
                        span.set_attribute("voice.output.outcome", "discarded")
                        return
                    for converted in self.resampler.flush():
                        self.pending.extend(converted.data.cast("B"))
                    await self.drain_packets(epoch, serial, final=True)
                    if not self.current(epoch, serial):
                        span.set_attribute("voice.output.outcome", "discarded")
                        return
                    if self.payload_samples != self.input_samples * 2:
                        raise RuntimeError("incomplete provider PCM drain")
                    self.last_payload_samples = self.payload_samples
                    self.last_padding_samples = self.padding_samples
                    span.set_attribute("voice.output.payload_samples", self.payload_samples)
                    span.set_attribute("voice.output.padding_samples", self.padding_samples)
                    span.set_attribute("voice.output.outcome", "drained")
                    duration = self.duration
                    self.empty_segment()
                    self.drain_task = None
                    # This reports the CLI pipe drain boundary, not receiver playout.
                    self.on_playback_finished(playback_position=duration, interrupted=False)
            except BaseException:
                span.set_attribute("voice.output.outcome", "cancelled" if not self.current(epoch, serial) else "failed")
                span.set_status(trace.Status(trace.StatusCode.ERROR))
                if self.current(epoch, serial):
                    self.media.fail()
                    raise
                # Retired writers may finish with a pipe error after reset.
                # Do not let the generic task supervisor fence their successor.

    def empty_segment(self):
        self.pending.clear()
        self.resampler = rtc.AudioResampler(24000, 48000, num_channels=1)
        self.duration = 0.0
        self.payload_samples = self.padding_samples = self.input_samples = 0
        self.accepted_samples = self.accepted_padding_samples = 0
        self.capturing = False

    def reset(self):
        self.serial += 1
        duration = self.duration
        self.total_discarded_samples += self.input_samples * 2 - self.accepted_samples
        self.total_unconfirmed_samples += self.accepted_samples - self.payload_samples
        self.total_unconfirmed_padding_samples += self.accepted_padding_samples - self.padding_samples
        if self.drain_task is not None:
            self.drain_task.cancel()
        self.empty_segment()
        # clear/fence also ends the SDK's capture state. Otherwise its next
        # capture is not counted and wait_for_playout can miss that segment.
        super().flush()
        while self._pending_playback_count:
            self.on_playback_finished(playback_position=duration, interrupted=True)

    def clear_buffer(self):
        if not self.media.closed:
            self.media.interrupt()
        else:
            self.reset()


class VccliMedia:
    def __init__(self, config, failed):
        self.config = config
        self.failed = failed
        self.on_output_started = None
        self.frames = asyncio.Queue(maxsize=5)
        self.ready = asyncio.Event()
        self.input = PipeInput(self)
        self.output = PipeOutput(self)
        self.processes = []
        self.spawning = set()
        self.closing_task = None
        self.tasks = set()
        self.media_tasks = set()
        self.expected_exit = set()
        self.closed = False
        self.address = self.sid = self.control = self.say = None
        self.anchor = None
        self.owns_session = False
        self.media_epoch = 0
        self.transition = asyncio.Lock()
        self.clearing = None

    def task(self, coro, media=False):
        task = asyncio.create_task(coro)
        self.tasks.add(task)
        if media:
            self.media_tasks.add(task)
        def finished(task):
            self.tasks.discard(task)
            self.media_tasks.discard(task)
            if not task.cancelled() and task.exception() is not None and not self.closed:
                self.fail()
        task.add_done_callback(finished)
        return task

    def fail(self):
        self.failed.set()
        self.fence()

    def discard(self):
        self.media_epoch += 1
        while not self.frames.empty():
            self.frames.get_nowait()
        self.output.reset()

    def fence(self):
        if self.closed:
            return
        self.closed = True
        self.ready.set()  # Wake blocked writers, which then see the terminal fence.
        self.discard()
        self.frames.put_nowait(None)
        for process in self.processes:
            # The final Macro detach closes its session immediately. Keep the
            # control anchor until fenced leave confirms teardown, even when
            # admission failed before its join acknowledgement was accepted.
            if process is not self.anchor or not self.owns_session:
                self.terminate(process)

    def terminate(self, process):
        self.expected_exit.add(process)
        if process.returncode is None:
            try:
                process.send_signal(signal.SIGTERM)
            except ProcessLookupError:
                pass

    async def reap(self, process):
        self.terminate(process)
        try:
            async with asyncio.timeout(.2):
                await process.wait()
        except asyncio.TimeoutError:
            if process.returncode is None:
                try:
                    process.kill()
                except ProcessLookupError:
                    pass
            async with asyncio.timeout(.2):
                await process.wait()

    def flags(self):
        return ("--voice-generation", self.control.generation,
                "--voice-identity", self.control.identity)

    async def spawn(self, *args, allow_closed=False, **kwargs):
        if self.closed and not allow_closed:
            raise RuntimeError("voice media fenced")
        creation = asyncio.create_task(self._spawn(*args, allow_closed=allow_closed, **kwargs))
        self.spawning.add(creation)
        def finished(task):
            self.spawning.discard(task)
            if not task.cancelled():
                task.exception()
        creation.add_done_callback(finished)
        # Cancellation cannot abandon a process while the OS is creating it.
        # Cleanup waits for these tasks before taking the final child snapshot.
        return await asyncio.shield(creation)

    async def _spawn(self, *args, allow_closed=False, **kwargs):
        if self.closed and not allow_closed:
            raise RuntimeError("voice media fenced")
        allowed = ("PATH", "HOME", "XDG_CONFIG_HOME", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS",
                   "VCCLI_SERVER")
        env = {key: os.environ[key] for key in allowed if key in os.environ}
        env["VCCLI_NO_AUTO_UPDATE"] = "1"
        binding = getattr(self.config, "owner_binding", None)
        if binding is not None:
            from owner_session import OwnerBinding
            if OwnerBinding.load(binding.path).digest != binding.digest:
                raise ValueError("public owner binding changed")
            args = (*args, *binding.cli_flags())
        process = await asyncio.create_subprocess_exec(
            self.config.vccli_bin, *args, env=env,
            stdin=kwargs.pop("stdin", asyncio.subprocess.DEVNULL),
            stdout=asyncio.subprocess.PIPE,
            stderr=kwargs.pop("stderr", asyncio.subprocess.DEVNULL), limit=16384, **kwargs)
        self.processes.append(process)
        if args[0] == "join":
            self.anchor = process
        if self.closed and not allow_closed:
            if process is not self.anchor or not self.owns_session:
                await self.reap(process)
            raise RuntimeError("voice media fenced")
        return process

    async def start(self, control, grant):
        process = await self.spawn("whoami", "--json")
        async with asyncio.timeout(3):
            raw = await process.stdout.read(16385)
            await process.wait()
        if process.returncode != 0 or len(raw) > 16384:
            raise RuntimeError("regular vccli login unavailable")
        if self.closed:
            raise RuntimeError("voice media fenced")
        owner = json.loads(raw)
        if "vc.user" not in owner.get("roles", []):
            raise RuntimeError("vccli role unavailable")
        self.owner = owner["sub"]
        binding = getattr(self.config, "owner_binding", None)
        if binding is not None:
            if self.owner != binding.owner:
                raise ValueError("regular CLI owner mismatch")
            binding.check_grant(control, grant)
        self.control = control
        # Remember the grant fence even if the join acknowledgement is lost.
        validate_grant(grant, control, self.owner)
        self.address = grant["address"]
        self.owns_session = True
        join = await self.join_grant(control, grant)
        self.task(self.events(join, join.stdout))
        await self.start_media()

    async def join_grant(self, control, grant, renew=False):
        with trace.get_tracer("macro.voice").start_as_current_span(
                "voice.vcd.control", record_exception=False, set_status_on_exception=False) as span:
            span.set_attribute("voice.vcd.operation", "renew" if renew else "join")
            span.set_attribute("voice.generation", self.control.generation)
            try:
                token = validate_grant(grant, control, self.owner)
                if self.address != grant["address"]:
                    raise RuntimeError("voice target changed")
                read_fd, write_fd = os.pipe()
                writer = None
                join = None
                try:
                    args = ["renew" if renew else "join", self.address, "--json",
                            "--livekit-token-fd", str(read_fd), *self.flags()]
                    if renew:
                        args += ["--sid", self.sid]
                    join = await self.spawn(*args, pass_fds=(read_fd,))
                    os.close(read_fd)
                    read_fd = -1
                    async with asyncio.timeout(3):
                        pipe = os.fdopen(write_fd, "wb", buffering=0)
                        write_fd = -1  # connect_write_pipe owns/closes it even on cancellation.
                        transport, protocol = await asyncio.get_running_loop().connect_write_pipe(
                            asyncio.streams.FlowControlMixin, pipe)
                        writer = asyncio.StreamWriter(transport, protocol, None, asyncio.get_running_loop())
                        writer.write(token.encode("ascii") + b"\n")
                        await writer.drain()
                        writer.close()
                        event = json.loads(await join.stdout.readline())
                        check_policy(event, control, self.address, self.sid)
                        if renew:
                            # Reject trailing objects and require the one-shot command to
                            # finish successfully; the original anchor stays attached.
                            if await join.stdout.read(1):
                                raise RuntimeError("invalid renew receipt")
                            await join.wait()
                            if join.returncode != 0:
                                raise RuntimeError("vcd renewal failed")
                        else:
                            self.sid = event["sid"]
                    return join
                except BaseException:
                    if join is not None and renew:
                        await self.reap(join)
                    raise
                finally:
                    if writer is not None:
                        writer.close()
                    if read_fd >= 0:
                        os.close(read_fd)
                    if write_fd >= 0:
                        os.close(write_fd)
            except BaseException:
                span.set_status(trace.Status(trace.StatusCode.ERROR))
                raise

    async def start_media(self):
        if self.closed:
            raise RuntimeError("voice media fenced")
        self.listen = await self.spawn("listen", self.address, *self.flags(), stderr=asyncio.subprocess.PIPE)
        async with asyncio.timeout(3):
            event = json.loads(await self.listen.stderr.readline())
            check_policy(event, self.control, self.address, self.sid)
        await self.start_output()
        self.task(self.events(self.listen, self.listen.stderr), media=True)
        self.task(self.receive(self.listen), media=True)
        self.task(self.watch(self.listen), media=True)
        self.ready.set()

    async def start_output(self):
        if self.closed:
            raise RuntimeError("voice media fenced")
        self.say = await self.spawn("say", self.address, *self.flags(), stdin=asyncio.subprocess.PIPE)
        # Pause after at most two 20 ms packets. A larger pipe backlog can
        # need the entire 100 ms drain deadline even with a healthy paced CLI
        # reader, including the OS pipe's write-readiness granularity.
        self.say.stdin.transport.set_write_buffer_limits(high=1920, low=1920)
        self.task(self.watch(self.say), media=True)

    async def stop_media(self):
        self.ready.clear()
        self.discard()
        children = [p for p in (getattr(self, "listen", None), self.say) if p is not None]
        for p in children:
            self.terminate(p)
        tasks = list(self.media_tasks)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*(self.reap(p) for p in children))
        await asyncio.gather(*tasks, return_exceptions=True)
        self.say = self.listen = None

    async def renew(self, control, grant):
        try:
            async with self.transition:
                if self.closed:
                    raise RuntimeError("voice media fenced")
                # Never send a higher-version/changed-roster token. The caller
                # must close the provider, fenced-leave and authorize a new join.
                if (control.generation != self.control.generation or control.identity != self.control.identity
                        or control.version != self.control.version or control.humans != self.control.humans):
                    raise RuntimeError("voice renewal requires unchanged policy")
                validate_grant(grant, control, self.owner)
                # The current signed lease remains enforced by vcd while its
                # same-SID renewal is checked. Preserve the live pipes and
                # resamplers: restarting them discards an in-flight response.
                # Never reopen ready or revive an epoch fenced during the await.
                await self.join_grant(control, grant, renew=True)
                if self.closed:
                    raise RuntimeError("voice media fenced")
        except BaseException:
            self.fail()
            raise

    def interrupt(self):
        if self.clearing is not None and not self.clearing.done():
            return
        if self.control is None or self.sid is None:
            self.fail()
            return
        self.ready.clear()
        # Retire only bot output. Human microphone frames and the provider
        # session must remain continuous while the SDK cancels/truncates its
        # response; closing that very AgentSession from its clear callback
        # interrupts the SDK's own interruption and loses the new question.
        self.media_epoch += 1
        self.output.reset()
        if self.say is not None:
            self.terminate(self.say)
        self.clearing = self.task(self.clear_output())

    async def receipt(self, command, op):
        with trace.get_tracer("macro.voice").start_as_current_span(
                "voice.vcd.control", record_exception=False, set_status_on_exception=False) as span:
            span.set_attribute("voice.vcd.operation", command)
            span.set_attribute("voice.generation", self.control.generation)
            try:
                process = await self.spawn(command, self.address, *self.flags(), "--json",
                                           *(["--sid", self.sid] if command == "output-clear" else []),
                                           allow_closed=command == "leave")
                try:
                    async with asyncio.timeout(.5):
                        raw = await process.stdout.read(16385)
                        await process.wait()
                        if process.returncode != 0 or len(raw) > 16384:
                            raise RuntimeError("vcd cleanup unconfirmed")
                        event = json.loads(raw)
                        check_receipt(event, op, self.sid, {
                            "generation": self.control.generation, "identity": self.control.identity})
                finally:
                    await self.reap(process)
            except BaseException:
                span.set_status(trace.Status(trace.StatusCode.ERROR))
                raise

    async def clear_output(self):
        async with self.transition:
            if self.closed:
                return
            # No stale writer may enqueue PCM after the native-source receipt.
            # Keep listen/AgentSession/provider alive: the SDK owns response
            # cancellation and truncation, and is already performing it here.
            old = self.say
            if old is not None:
                await self.reap(old)
            self.say = None
            await self.receipt("output-clear", "output-cleared")
            await self.start_output()
            if self.closed:
                raise RuntimeError("voice media fenced")
            self.ready.set()

    async def events(self, process, reader):
        try:
            while not self.closed:
                raw = await reader.readline()
                if not raw:
                    raise RuntimeError("vcd control EOF")
                event = json.loads(raw)
                if event.get("op") in ("closed", "error") or "error" in event:
                    raise RuntimeError("vcd media closed")
                if event.get("op") == "joined":
                    check_policy(event, self.control, self.address, self.sid)
        except Exception:
            if not self.closed and process not in self.expected_exit:
                self.fail()

    async def watch(self, process):
        await process.wait()
        if not self.closed and process not in self.expected_exit:
            self.fail()

    async def receive(self, process):
        resampler = rtc.AudioResampler(48000, 24000, num_channels=1)
        pending = bytearray()
        try:
            while not self.closed:
                pcm = await process.stdout.readexactly(1920)
                frame = rtc.AudioFrame(pcm, 48000, 1, 960)
                for converted in resampler.push(frame):
                    if self.closed:
                        return
                    # Native resampler blocks are not necessarily 20 ms. Split
                    # them so the five-frame queue really represents 100 ms.
                    pending.extend(converted.data.cast("B"))
                    while len(pending) >= 960:
                        packet = bytes(pending[:960])
                        del pending[:960]
                        async with asyncio.timeout(.1):
                            await self.frames.put(rtc.AudioFrame(packet, 24000, 1, 480))
        except Exception:
            if not self.closed and process not in self.expected_exit:
                self.fail()

    async def write(self, pcm, epoch=None, *, on_accepted=None, authorized=None):
        if self.closed:
            raise RuntimeError("voice output fenced")
        epoch = self.media_epoch if epoch is None else epoch
        try:
            await self.ready.wait()
            if epoch != self.media_epoch or (authorized is not None and not authorized()):
                return
            if self.closed or self.say is None:
                raise RuntimeError("voice output fenced")
            async with asyncio.timeout(.1):
                self.say.stdin.write(pcm)
                if on_accepted is not None:
                    on_accepted()
                await self.say.stdin.drain()
        except Exception:
            # Interrupt/clear discard the epoch before closing its say pipe. A
            # pending drain may then fail on that intentionally retired pipe;
            # it must not fence the replacement. Same-epoch failures stay fatal.
            if epoch != self.media_epoch or (authorized is not None and not authorized()):
                return
            self.fail()
            raise RuntimeError("voice output backpressure") from None

    async def aclose(self):
        if self.closing_task is None:
            self.closing_task = asyncio.create_task(self._close())
        cancelled = False
        while not self.closing_task.done():
            try:
                await asyncio.shield(self.closing_task)
            except asyncio.CancelledError:
                cancelled = True
            except Exception:
                break
        if cancelled:
            if not self.closing_task.cancelled():
                self.closing_task.exception()
            raise asyncio.CancelledError
        return self.closing_task.result()

    async def _close(self):
        self.fence()
        tasks = list(self.tasks)
        for task in tasks:
            task.cancel()
        try:
            await asyncio.gather(*list(self.spawning), return_exceptions=True)
            await asyncio.gather(*(self.reap(p) for p in self.processes if p is not self.anchor))
            await asyncio.gather(*tasks, return_exceptions=True)
            if self.address and self.owns_session:
                # Keep the original fence even without a join ack. An absent or
                # successor session never permits an unscoped leave fallback.
                await self.receipt("leave", "leave-ok")
                self.owns_session = False
        finally:
            self.fence()
            await asyncio.gather(*(self.reap(p) for p in self.processes))
            await asyncio.gather(*tasks, return_exceptions=True)

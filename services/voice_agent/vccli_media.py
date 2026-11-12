"""One vcd participant via existing CLI pipes; no direct worker RTC connection."""
import asyncio
import base64
import hashlib
import json
import os
import signal
import stat
import time

from livekit import rtc
from livekit.agents.voice import io


async def owner_proof(fd):
    """Read a launcher's regular-owner access token from a bounded inherited pipe."""
    if fd < 3 or not stat.S_ISFIFO(os.fstat(fd).st_mode):
        raise ValueError("vcd owner proof requires an inherited pipe")
    reader = asyncio.StreamReader(limit=16384)
    transport, _ = await asyncio.get_running_loop().connect_read_pipe(
        lambda: asyncio.StreamReaderProtocol(reader), os.fdopen(os.dup(fd), "rb", buffering=0))
    try:
        async with asyncio.timeout(3):
            value = b""
            while len(value) <= 16384:
                chunk = await reader.read(min(4096, 16385 - len(value)))
                if not chunk:
                    break
                value += chunk
        if not value or len(value) > 16384:
            raise ValueError("invalid vcd owner proof")
        return value.decode("ascii").strip()
    finally:
        transport.close()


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
        if (claims["sub"] != identity or not now < claims["exp"] <= now + 300
                or claims.get("nbf", 0) > now or video.get("room") != control.room
                or any(video.get(k) is not True for k in ("roomJoin", "canPublish", "canSubscribe"))
                or any(video.get(k) for k in ("roomAdmin", "roomCreate", "roomList", "roomRecord", "canPublishData"))
                or video.get("canPublishSources") != ["microphone"] or claims.get("sip")):
            raise ValueError
    except (ValueError, KeyError, IndexError, TypeError):
        raise ValueError("invalid voice room grant") from None
    return token


def check_policy(event, control):
    expected = {"version": 1, "generation": control.generation,
                "controlVersion": control.version, "identity": control.identity,
                "humanIdentities": sorted(control.humans)}
    policy = event.get("voicePolicy")
    if not isinstance(policy, dict):
        raise RuntimeError("vcd source and lease policy unavailable")
    policy = {**policy, "humanIdentities": sorted(policy.get("humanIdentities", []))}
    if event.get("op") != "joined" or policy != expected:
        raise RuntimeError("vcd source and lease policy mismatch")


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

    async def capture_frame(self, frame):
        if self.media.closed:
            return
        await super().capture_frame(frame)
        if frame.sample_rate != 24000 or frame.num_channels != 1 or frame.samples_per_channel > 2400:
            self.media.fail()
            raise RuntimeError("invalid provider PCM")
        for converted in self.resampler.push(frame):
            self.pending.extend(converted.data.cast("B"))
        while len(self.pending) >= 1920:
            packet = bytes(self.pending[:1920])
            del self.pending[:1920]
            await self.media.write(packet)
            self.duration += .02

    def flush(self):
        # The final partial 20 ms is discarded rather than retained across turns.
        super().flush()
        self.pending.clear()
        self.resampler = rtc.AudioResampler(24000, 48000, num_channels=1)
        self.on_playback_finished(playback_position=self.duration, interrupted=False)
        self.duration = 0.0

    def clear_buffer(self):
        self.pending.clear()
        # Current CLI has no acknowledged output flush. Stop the bridge instead
        # of claiming that bytes already in vcd's native queue were revoked.
        if not self.media.closed:
            self.media.fail()
        self.on_playback_finished(playback_position=self.duration, interrupted=True)
        self.duration = 0.0


class VccliMedia:
    def __init__(self, config, failed):
        self.config = config
        self.failed = failed
        self.frames = asyncio.Queue(maxsize=5)
        self.input = PipeInput(self)
        self.output = PipeOutput(self)
        self.processes = []
        self.tasks = set()
        self.closed = False
        self.address = None
        self.say = None
        self.owns_session = False

    def fail(self):
        self.failed.set()
        self.fence()

    def fence(self):
        self.closed = True
        while not self.frames.empty():
            self.frames.get_nowait()
        self.frames.put_nowait(None)
        for process in self.processes:
            if process.returncode is None:
                try:
                    process.send_signal(signal.SIGTERM)
                except ProcessLookupError:
                    pass

    async def spawn(self, *args, **kwargs):
        # Only inherit the regular CLI login environment. Never forward worker,
        # provider or room credentials, nor fixture VCCLI_TOKEN auth.
        allowed = ("PATH", "HOME", "XDG_CONFIG_HOME", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS",
                   "VCCLI_SERVER", "VCCLI_ISSUER", "VCCLI_CLIENT_ID", "VCCLI_PROJECT_ID")
        env = {key: os.environ[key] for key in allowed if key in os.environ}
        env["VCCLI_NO_AUTO_UPDATE"] = "1"
        process = await asyncio.create_subprocess_exec(
            self.config.vccli_bin, *args, env=env,
            stdin=kwargs.pop("stdin", asyncio.subprocess.DEVNULL),
            stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL,
            limit=16384, **kwargs)
        self.processes.append(process)
        if self.closed:
            process.terminate()
            raise RuntimeError("voice media fenced")
        return process

    async def start(self, control, grant):
        process = await self.spawn("whoami", "--json")
        async with asyncio.timeout(3):
            raw = await process.stdout.read(16385)
            await process.wait()
        if process.returncode != 0 or len(raw) > 16384:
            raise RuntimeError("regular vccli login unavailable")
        owner = json.loads(raw)
        if "vc.user" not in owner.get("roles", []):
            raise RuntimeError("vccli role unavailable")
        self.owner = owner["sub"]
        await self.join_grant(control, grant)
        listen = await self.spawn("listen", self.address)
        self.say = await self.spawn("say", self.address, stdin=asyncio.subprocess.PIPE)
        self.say.stdin.transport.set_write_buffer_limits(high=1920 * 5, low=1920)
        self.tasks.add(asyncio.create_task(self.receive(listen)))
        for child in (listen, self.say):
            self.tasks.add(asyncio.create_task(self.watch(child)))

    async def join_grant(self, control, grant, renew=False):
        token = validate_grant(grant, control, self.owner)
        if self.address is not None and self.address != grant["address"]:
            raise RuntimeError("voice target changed")
        self.address = grant["address"]
        read_fd, write_fd = os.pipe()
        writer = None
        try:
            args = ["join", self.address, "--json", "--livekit-token-fd", str(read_fd)]
            if renew:
                args += ["--seconds", "1"]
            join = await self.spawn(*args, pass_fds=(read_fd,))
            self.owns_session = True
            os.close(read_fd)
            read_fd = -1
            async with asyncio.timeout(3):
                transport, protocol = await asyncio.get_running_loop().connect_write_pipe(
                    asyncio.streams.FlowControlMixin, os.fdopen(write_fd, "wb", buffering=0))
                write_fd = -1
                writer = asyncio.StreamWriter(transport, protocol, None, asyncio.get_running_loop())
                writer.write(token.encode("ascii") + b"\n")
                await writer.drain()
                writer.close()
                event = json.loads(await join.stdout.readline())
                check_policy(event, control)
            if not renew:
                self.tasks.add(asyncio.create_task(self.events(join)))
            else:
                # Bound the temporary renewal attachment; the original join
                # remains the session keeper. No new SFU identity is allocated.
                join.terminate()
                async with asyncio.timeout(.5):
                    await join.wait()
        finally:
            if writer is not None:
                writer.close()
            if read_fd >= 0:
                os.close(read_fd)
            if write_fd >= 0:
                os.close(write_fd)

    async def renew(self, control, grant):
        if self.closed:
            raise RuntimeError("voice media fenced")
        await self.join_grant(control, grant, renew=True)

    async def events(self, process):
        try:
            while not self.closed:
                raw = await process.stdout.readline()
                if not raw:
                    raise RuntimeError("vcd control EOF")
                event = json.loads(raw)
                if event.get("op") in ("closed", "error"):
                    raise RuntimeError("vcd media closed")
        except Exception:
            if not self.closed:
                self.fail()

    async def watch(self, process):
        await process.wait()
        if not self.closed:
            self.fail()

    async def receive(self, process):
        resampler = rtc.AudioResampler(48000, 24000, num_channels=1)
        try:
            while not self.closed:
                pcm = await process.stdout.readexactly(1920)
                frame = rtc.AudioFrame(pcm, 48000, 1, 960)
                for converted in resampler.push(frame):
                    if self.closed:
                        return
                    if self.frames.full():
                        self.frames.get_nowait()
                    self.frames.put_nowait(converted)
        except Exception:
            if not self.closed:
                self.fail()

    async def write(self, pcm):
        if self.closed or self.say is None:
            raise RuntimeError("voice output fenced")
        try:
            async with asyncio.timeout(.1):
                self.say.stdin.write(pcm)
                await self.say.stdin.drain()
        except Exception:
            self.fail()
            raise RuntimeError("voice output backpressure") from None

    async def aclose(self):
        self.fence()
        for task in self.tasks:
            task.cancel()
        async def reap(process):
            try:
                async with asyncio.timeout(.2):
                    await process.wait()
            except asyncio.TimeoutError:
                if process.returncode is None:
                    try:
                        process.kill()
                    except ProcessLookupError:
                        pass
                await process.wait()
        await asyncio.gather(*(reap(p) for p in self.processes))
        await asyncio.gather(*self.tasks, return_exceptions=True)
        if self.address and self.owns_session:
            # Explicit leave also closes the vcd pending join; detach's grace is insufficient.
            self.closed = False
            try:
                leave = await self.spawn("leave", self.address, "--json")
                async with asyncio.timeout(.5):
                    await leave.wait()
                if leave.returncode != 0:
                    raise RuntimeError("vcd leave unconfirmed")
                self.owns_session = False
            finally:
                self.fence()
                await asyncio.gather(*(reap(p) for p in self.processes))

"""Strict local registration handoff protocol, independent of the AgentServer SDK."""
import asyncio
from dataclasses import dataclass, asdict
import json
import os
import re
import stat
import uuid

import aiohttp
from opentelemetry import trace
from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator

LEASE_SECONDS = 2.0
REQUEST_SECONDS = 0.5
MAX_BODY = 2048
TRACEPARENT = re.compile(r"00-[0-9a-f]{32}-[0-9a-f]{16}-0[01]\Z")
SIGNING_ENV = ("LIVEKIT_API_KEY", "LIVEKIT_API_SECRET", "LIVEKIT_WORKER_TOKEN")


def reject_signing_environment():
    if any(name in os.environ for name in SIGNING_ENV):
        raise ValueError("executor signing environment forbidden")


async def read_auth(fd):
    """Consume a dedicated bounded secret pipe, never an env/argv secret value."""
    if fd < 3 or not stat.S_ISFIFO(os.fstat(fd).st_mode):
        raise ValueError("handoff authentication requires an inherited pipe")
    reader = asyncio.StreamReader(limit=257)
    transport, _ = await asyncio.get_running_loop().connect_read_pipe(
        lambda: asyncio.StreamReaderProtocol(reader), os.fdopen(fd, "rb", buffering=0))
    try:
        async with asyncio.timeout(REQUEST_SECONDS):
            value = b""
            while len(value) <= 256:
                chunk = await reader.read(257 - len(value))
                if not chunk:
                    break
                value += chunk
        if not 32 <= len(value) <= 256 or not re.fullmatch(rb"[A-Za-z0-9_-]+", value):
            raise ValueError("invalid handoff authentication")
        return value.decode("ascii")
    finally:
        transport.close()


@dataclass(frozen=True)
class Identity:
    callId: str
    generation: str
    dispatchId: str
    roomName: str
    agentName: str

    @classmethod
    def parse(cls, value):
        if not isinstance(value, dict) or set(value) != set(cls.__dataclass_fields__):
            raise ValueError("invalid handoff fields")
        if any(not isinstance(item, str) or not item or len(item) > 256
               or any(ord(c) < 33 or ord(c) > 126 for c in item) for item in value.values()):
            raise ValueError("invalid handoff identity")
        for name in ("callId", "generation"):
            if str(uuid.UUID(value[name])) != value[name]:
                raise ValueError("invalid handoff identity")
        if value["agentName"] != "macro-voice":
            raise ValueError("invalid handoff agent")
        return cls(**value)

    @classmethod
    def from_job(cls, job, agent_name="macro-voice"):
        # Only public scheduling identity crosses the boundary, never the SDK job.
        value = json.loads(job.metadata)
        return cls.parse({"callId": value["callId"], "generation": value["generation"],
                          "dispatchId": job.dispatch_id, "roomName": job.room.name,
                          "agentName": agent_name})

    def body(self):
        return asdict(self)


def trace_headers(headers):
    value = headers.get("traceparent", "")
    if (isinstance(value, str) and TRACEPARENT.fullmatch(value)
            and value[3:35] != "0" * 32 and value[36:52] != "0" * 16):
        return {"traceparent": value}
    return {}


def socket_path(value):
    if not value or not os.path.isabs(value) or len(value.encode()) > 100:
        raise ValueError("absolute local handoff socket required")
    return value


class BridgeClient:
    def __init__(self, path, auth, identity):
        self.identity = identity
        self.sequence = 0
        self.lock = asyncio.Lock()
        self.http = aiohttp.ClientSession(
            connector=aiohttp.UnixConnector(path=socket_path(path)), trust_env=False,
            timeout=aiohttp.ClientTimeout(total=REQUEST_SECONDS),
            headers={"Authorization": "Bearer " + auth})

    async def request(self, operation):
        async with self.lock:
            return await self._request(operation)

    async def _request(self, operation):
        self.sequence += 1
        headers = {"X-Voice-Sequence": str(self.sequence)}
        with trace.get_tracer("macro.voice").start_as_current_span(
                "voice.handoff." + operation, record_exception=False, set_status_on_exception=False) as span:
            span.set_attribute("voice.generation", self.identity.generation)
            TraceContextTextMapPropagator().inject(headers)
            async with self.http.post("http://localhost/" + operation,
                                      json=self.identity.body(), headers=trace_headers(headers) | {
                                          "X-Voice-Sequence": str(self.sequence)},
                                      allow_redirects=False) as response:
                if response.status != 200:
                    raise RuntimeError("voice handoff denied")
                raw = await response.content.read(MAX_BODY + 1)
                if len(raw) > MAX_BODY:
                    raise RuntimeError("invalid handoff receipt")
                value = json.loads(raw)
                if (not isinstance(value, dict) or set(value) != {"identity", "sequence", "state"}
                        or value["identity"] != self.identity.body()
                        or type(value["sequence"]) is not int or value["sequence"] != self.sequence
                        or value["state"] not in ("running", "revoking", "stopped", "unsafe")):
                    raise RuntimeError("invalid handoff receipt")
                span.set_attribute("voice.handoff.state", value["state"])
                return value["state"]

    async def aclose(self):
        await self.http.close()

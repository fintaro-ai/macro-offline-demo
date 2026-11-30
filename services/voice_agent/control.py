"""Authenticated, bounded worker admission. A failed renewal always stops audio."""
from dataclasses import dataclass
from vccli_media import owner_proof
from datetime import datetime
import math
import aiohttp
from opentelemetry import trace
from opentelemetry.trace import SpanKind
from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator


@dataclass(frozen=True)
class Control:
    generation: str
    version: int
    desired: str
    muted: bool
    identity: str
    room: str
    expires_at: float
    lease_seconds: float
    humans: frozenset[str]
    expires_in_seconds: float

    @classmethod
    def parse(cls, value):
        result = cls(
            str(value["generation"]), int(value["controlVersion"]),
            value["desiredStatus"], bool(value["muted"]), value["botIdentity"],
            value["roomName"], datetime.fromisoformat(value["expiresAt"].replace("Z", "+00:00")).timestamp(),
            float(value["leaseSeconds"]), frozenset(value["humanIdentities"]),
            float(value["expiresInSeconds"]),
        )
        if (result.desired not in ("running", "paused", "removed")
                or not math.isfinite(result.lease_seconds)
                or not 0 < result.lease_seconds <= 10
                or not math.isfinite(result.expires_in_seconds)
                or not 0 <= result.expires_in_seconds <= 600):
            raise ValueError("invalid control state")
        return result


class Controller:
    def __init__(self, config, call_id, generation, worker_id, dispatch_id):
        self.url = f"{config.control_url}/call/record/{call_id}/voice/worker"
        self.version = None
        self.config = config
        self.owner_token = None
        self.body = {"generation": generation, "workerId": worker_id, "dispatchId": dispatch_id}
        self.http = aiohttp.ClientSession(
            timeout=aiohttp.ClientTimeout(total=3),
            headers={"Authorization": f"Bearer {config.control_secret}"},
            trust_env=False,
        )

    async def request(self, operation, observed="connecting"):
        body = {**self.body, "observedStatus": observed}
        if self.version is not None:
            body["controlVersion"] = self.version
        with trace.get_tracer("macro.voice").start_as_current_span("voice.control", kind=SpanKind.CLIENT, record_exception=False, set_status_on_exception=False) as span:
            span.set_attribute("voice.control.operation", operation)
            headers = {}
            TraceContextTextMapPropagator().inject(headers)
            async with self.http.post(f"{self.url}/{operation}", json=body, headers=headers, allow_redirects=False) as response:
                span.set_attribute("http.response.status_code", response.status)
                if response.status != 200:
                    span.set_status(trace.Status(trace.StatusCode.ERROR))
                    raise RuntimeError("voice admission denied")
                value = await response.json()
                if operation == "release":
                    return None
                control = Control.parse(value)
                if self.config.owner_binding is not None:
                    self.config.owner_binding.check_control(control)
                return control

    async def grant(self, control):
        if self.owner_token is None:
            if self.config.owner_binding is not None:
                raise ValueError("fresh bound owner proof unavailable")
            self.owner_token = await owner_proof(self.config.vcd_owner_fd)
        # Grant renewal is authorization, not an observation of the agent state.
        body = {**self.body, "controlVersion": control.version}
        async with self.http.post(f"{self.url}/room-grant", json=body,
                                  headers={"X-Vcd-Authorization": "Bearer " + self.owner_token},
                                  allow_redirects=False) as response:
            if response.status != 200:
                raise RuntimeError("voice room grant denied")
            grant = await response.json()
            if self.config.owner_binding is not None:
                self.config.owner_binding.check_grant(control, grant)
            return grant

    async def aclose(self):
        self.owner_token = None
        await self.http.close()

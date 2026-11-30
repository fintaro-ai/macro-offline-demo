import asyncio
import time
from types import SimpleNamespace

import pytest

import worker
from control import Control


@pytest.mark.asyncio
async def test_active_session_closes_before_grant_expiry_if_renewal_is_denied(monkeypatch):
    generation = "00000000-0000-4000-8000-000000000002"
    grant_expiry = None
    shutdown_at = None
    grant_requests = []
    events = []

    class Controller:
        def __init__(self, *_):
            pass

        async def request(self, operation, *_):
            if operation == "release":
                events.append("released")
                return None
            return Control(
                generation, 1, "running", False, "vcd-owner-fixture", "room",
                time.time() + 60, 10, frozenset({"human"}), 60,
            )

        async def grant(self, _control):
            nonlocal grant_expiry
            grant_requests.append(time.monotonic())
            if len(grant_requests) == 1:
                grant_expiry = time.monotonic() + 8
                return SimpleNamespace(expires_at=grant_expiry)
            raise RuntimeError("voice room grant denied")

        async def aclose(self):
            pass

    class Voice(worker.Voice):
        async def apply(self, control, authorize=None, epoch=None):
            grant = await self.grant(control)
            self.microphones = SimpleNamespace(closed=False, fence=lambda: None)
            self.session_started = grant.expires_at > time.monotonic()
            events.append("session started")

        async def aclose(self):
            if self.session_started:
                events.append("session closed")
                self.session_started = False
            return True

    def shutdown(**_):
        nonlocal shutdown_at
        shutdown_at = time.monotonic()

    context = SimpleNamespace(
        voice_config=SimpleNamespace(max_seconds=60),
        job=SimpleNamespace(
            metadata=(f'{{"callId":"00000000-0000-4000-8000-000000000001",'
                      f'"generation":"{generation}"}}'),
            room=SimpleNamespace(name="room"),
            dispatch_id="dispatch",
        ),
        add_shutdown_callback=lambda _: None,
        shutdown=shutdown,
    )
    monkeypatch.setattr(worker, "Controller", Controller)
    monkeypatch.setattr(worker, "Voice", Voice)

    with pytest.raises(RuntimeError, match="^voice room grant denied$"):
        await asyncio.wait_for(worker.run_voice(context), timeout=4)

    assert len(grant_requests) == 2
    assert events == ["session started", "session closed", "released"]
    assert context.cleanup_confirmed
    assert grant_requests[1] <= shutdown_at < grant_expiry
    print("First room grant accepted. Renewal denied. Session closed and released before grant expiry.")

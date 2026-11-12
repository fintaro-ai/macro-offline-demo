"""Pinned SDK wire contract, using an in-memory transport with no sockets.

These assertions describe the worker's GA protocol; they do not establish a
gateway's support for GA sessions, semantic VAD, or legacy beta negotiation.
"""
import asyncio
import base64
import json

import aiohttp
import pytest
from livekit import rtc
from livekit.agents import APIConnectOptions

from worker import ProviderModel


class MemoryWebSocket:
    def __init__(self):
        self.sent = asyncio.Queue()
        self.incoming = asyncio.Queue()
        self.closed = asyncio.Event()

    async def send_str(self, payload):
        self.sent.put_nowait(json.loads(payload))

    async def receive(self):
        return await self.incoming.get()

    async def close(self):
        self.closed.set()
        self.incoming.put_nowait(aiohttp.WSMessage(aiohttp.WSMsgType.CLOSED, None, None))


@pytest.mark.asyncio
@pytest.mark.parametrize(("base_url", "expected_url"), [
    ("https://gateway.invalid/v1", "wss://gateway.invalid/v1/realtime?model=model%2Falias%2Btest"),
    ("https://gateway.invalid/v1/realtime", "wss://gateway.invalid/v1/realtime?model=model%2Falias%2Btest"),
    ("https://gateway.invalid", "wss://gateway.invalid/realtime?model=model%2Falias%2Btest"),
    ("https://gateway.invalid/proxy/v1", "wss://gateway.invalid/proxy/v1?model=model%2Falias%2Btest"),
])
async def test_realtime_wire_contract_without_network(monkeypatch, base_url, expected_url):
    socket = MemoryWebSocket()
    requests = []

    class MemoryHTTP:
        async def ws_connect(self, *, url, headers):
            # No URL can leave this in-memory transport, including redirects.
            assert url == expected_url
            requests.append((url, headers))
            return socket

    def reject_http_session(*args, **kwargs):
        raise AssertionError("unexpected network transport")

    monkeypatch.setattr(aiohttp, "ClientSession", reject_http_session)
    monkeypatch.setenv("OPENAI_API_KEY", "unused-ambient-synthetic")
    monkeypatch.setenv("OPENAI_BASE_URL", "https://unexpected.invalid")
    model = ProviderModel(
        base_url=base_url, api_key="explicit-synthetic", model="model/alias+test",
        input_audio_transcription=None, tracing=None, http_session=MemoryHTTP(),
        max_session_duration=None,
        conn_options=APIConnectOptions(max_retry=0, timeout=5, liveness_timeout=5),
    )
    session = model.session()
    try:
        event = await asyncio.wait_for(socket.sent.get(), 2)
        assert requests == [(expected_url, {
            "User-Agent": "LiveKit Agents", "Authorization": "Bearer explicit-synthetic",
        })]
        assert event["type"] == "session.update"
        settings = event["session"]
        assert settings["type"] == "realtime"
        assert settings["model"] == "model/alias+test"
        assert settings["output_modalities"] == ["audio"]
        assert settings["audio"]["input"] == {
            "format": {"type": "audio/pcm", "rate": 24000},
            "noise_reduction": None, "transcription": None,
            "turn_detection": {
                "type": "semantic_vad", "create_response": True,
                "eagerness": "medium", "interrupt_response": True,
            },
        }
        assert settings["audio"]["output"] == {
            "format": {"type": "audio/pcm", "rate": 24000},
            "speed": 1.0, "voice": "marin",
        }
        assert settings["tracing"] is None
        assert settings["max_output_tokens"] == "inf"

        pcm = bytes(4800)
        session.push_audio(rtc.AudioFrame(pcm, 24000, 1, 2400))
        audio = await asyncio.wait_for(socket.sent.get(), 2)
        assert audio["type"] == "input_audio_buffer.append"
        assert base64.b64decode(audio["audio"]) == pcm

        generation_created = asyncio.Event()
        session.on("generation_created", lambda event: generation_created.set())
        socket.incoming.put_nowait(aiohttp.WSMessage(aiohttp.WSMsgType.TEXT, json.dumps({
            "type": "response.created",
            "response": {"id": "synthetic-response", "status": "in_progress", "output": []},
        }), None))
        await asyncio.wait_for(generation_created.wait(), 2)
        session.interrupt()
        cancelled = await asyncio.wait_for(socket.sent.get(), 2)
        assert cancelled["type"] == "response.cancel"
    finally:
        await asyncio.wait_for(session.aclose(), 2)
        await model.aclose()
    assert socket.closed.is_set()

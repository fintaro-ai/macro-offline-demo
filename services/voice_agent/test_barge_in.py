"""Actual pinned AgentSession interruption over in-memory provider and CLI pipes."""
import asyncio
import base64
import json
import logging
import time
from types import SimpleNamespace

import aiohttp
import pytest

from worker import Voice
from test_provider_contract import MemoryWebSocket
from test_vccli_media import CONTROL, cli_fixture, grant


class ProviderPeer(MemoryWebSocket):
    def __init__(self):
        super().__init__()
        self.connections = 0
        self.closed_http = False
        self.connector = None
        self.commands = []

    async def ws_connect(self, **kwargs):
        self.connections += 1
        return self

    async def send_str(self, payload):
        event = json.loads(payload)
        self.commands.append(event)
        await super().send_str(payload)
        if event['type'] == 'session.update':
            self.emit({'type': 'session.updated', 'session': event['session']})

    def emit(self, event):
        self.incoming.put_nowait(aiohttp.WSMessage(aiohttp.WSMsgType.TEXT, json.dumps(event), None))

    async def close(self):
        self.closed_http = True
        await super().close()

    def response(self, response, item):
        self.emit({'type': 'response.created', 'response': {'id': response, 'status': 'in_progress', 'output': []}})
        self.emit({'type': 'response.output_item.added', 'response_id': response, 'output_index': 0,
                   'item': {'id': item, 'type': 'message', 'role': 'assistant', 'status': 'in_progress', 'content': []}})
        self.emit({'type': 'response.content_part.added', 'response_id': response, 'item_id': item,
                   'output_index': 0, 'content_index': 0, 'part': {'type': 'audio', 'transcript': ''}})

    def audio(self, response, item):
        self.emit({'type': 'response.output_audio.delta', 'response_id': response, 'item_id': item,
                   'output_index': 0, 'content_index': 0, 'delta': base64.b64encode(bytes(960)).decode()})


async def until(predicate, timeout=3):
    async with asyncio.timeout(timeout):
        while not predicate():
            await asyncio.sleep(.01)


@pytest.mark.asyncio
async def test_sdk_barge_in_cancels_response_keeps_provider_and_answers_successor(cli_fixture, monkeypatch, caplog):
    import worker
    caplog.set_level(logging.INFO, logger="macro.voice")
    media, log = cli_fixture()
    await media.start(CONTROL, grant())
    peer = ProviderPeer()
    monkeypatch.setattr(worker, 'ProviderHTTP', lambda: peer)
    voice = Voice(None, SimpleNamespace(base_url='https://provider.invalid/v1', key='synthetic', model='synthetic'))
    voice.microphones = media
    try:
        await voice.start_provider(voice.epoch)
        await until(lambda: peer.connections == 1)
        media.on_output_started = voice.note_output_started
        first_turn_started = time.monotonic()
        peer.response('first', 'first-item')
        # The product worker disables the SDK's first-turn input discard.
        for _ in range(15):
            peer.audio('first', 'first-item')
            await asyncio.sleep(.02)
        await until(lambda: voice.observed == 'speaking')
        from livekit import rtc
        for _ in range(8):
            await media.frames.put(rtc.AudioFrame(b'\x00\x10' * 480, 24000, 1, 480))
            await asyncio.sleep(.02)
        await until(lambda: any(e['type'] == 'input_audio_buffer.append'
                               and any(base64.b64decode(e['audio'])) for e in peer.commands), timeout=.5)
        assert time.monotonic() - first_turn_started < 1.0
        before = media.output.total_drained_samples
        old_say, old_listen = media.say, media.listen
        peer.emit({'type': 'input_audio_buffer.speech_started', 'audio_start_ms': 0, 'item_id': 'human-second'})
        await until(lambda: any(e['type'] == 'response.cancel' for e in peer.commands))
        peer.emit({'type': 'response.done', 'response': {'id': 'first', 'status': 'cancelled', 'output': []}})
        await until(lambda: media.clearing is not None)
        await media.clearing
        assert not media.closed and not voice.failed.is_set()
        assert old_say.returncode is not None and media.say is not old_say
        assert media.listen is old_listen and old_listen.returncode is None
        assert peer.connections == 1 and not peer.closed.is_set()
        peer.emit({'type': 'input_audio_buffer.speech_stopped', 'audio_end_ms': 500, 'item_id': 'human-second'})
        peer.response('second', 'second-item')
        for _ in range(15):
            peer.audio('second', 'second-item')
            await asyncio.sleep(.02)
        await until(lambda: media.output.total_drained_samples > before)
        assert voice.observed == 'speaking' and not voice.failed.is_set()
        timing = [record for record in caplog.records if record.name == "macro.voice"
                  and record.msg == "voice reply timing boundary=cli-pipe first_pcm_ms=%d"]
        assert len(timing) == 1 and timing[0].args[0] >= 0
        commands = [json.loads(line)[0] for line in log.read_text().splitlines()]
        assert commands.count('join') == 1 and commands.count('listen') == 1
        assert commands.count('output-clear') == 1 and commands.count('say') == 2
        assert any(e['type'] == 'conversation.item.truncate' for e in peer.commands)
    finally:
        assert await voice.aclose()


@pytest.mark.asyncio
async def test_first_turn_forwards_non_silent_microphone_input_without_aec_discard(cli_fixture, monkeypatch):
    import worker
    from livekit import rtc
    media, _ = cli_fixture()
    await media.start(CONTROL, grant())
    peer = ProviderPeer()
    monkeypatch.setattr(worker, 'ProviderHTTP', lambda: peer)
    voice = Voice(None, SimpleNamespace(base_url='https://provider.invalid/v1', key='synthetic', model='synthetic'))
    voice.microphones = media
    try:
        await voice.start_provider(voice.epoch)
        await until(lambda: peer.connections == 1)
        peer.response('first-turn', 'first-turn-item')
        for _ in range(10):
            peer.audio('first-turn', 'first-turn-item')
            await asyncio.sleep(.02)
        await until(lambda: voice.observed == 'speaking')
        pcm = b'\x00\x10' * 480
        for _ in range(8):
            await media.frames.put(rtc.AudioFrame(pcm, 24000, 1, 480))
            await asyncio.sleep(.02)
        await until(lambda: any(e['type'] == 'input_audio_buffer.append'
                               and any(base64.b64decode(e['audio'])) for e in peer.commands), timeout=.8)
        assert not voice.failed.is_set()
    finally:
        assert await voice.aclose()


@pytest.mark.asyncio
async def test_real_sdk_interruption_during_pending_pipe_drain(cli_fixture, monkeypatch):
    import worker
    media, _ = cli_fixture()
    await media.start(CONTROL, grant())
    peer = ProviderPeer()
    monkeypatch.setattr(worker, 'ProviderHTTP', lambda: peer)
    voice = Voice(None, SimpleNamespace(base_url='https://provider.invalid/v1', key='synthetic', model='synthetic'))
    voice.microphones = media
    entered, release = asyncio.Event(), asyncio.Event()
    original = media.say.stdin.drain
    async def blocked_drain():
        entered.set()
        await release.wait()
        await original()
    try:
        await voice.start_provider(voice.epoch)
        await until(lambda: peer.connections == 1)
        peer.response('first', 'first-item')
        for _ in range(10):
            peer.audio('first', 'first-item')
            await asyncio.sleep(.02)
        await until(lambda: voice.observed == 'speaking')
        media.say.stdin.drain = blocked_drain
        peer.audio('first', 'first-item')
        peer.audio('first', 'first-item')
        await asyncio.wait_for(entered.wait(), 1)
        peer.emit({'type': 'input_audio_buffer.speech_started', 'audio_start_ms': 0, 'item_id': 'human-second'})
        await until(lambda: any(e['type'] == 'response.cancel' for e in peer.commands))
        peer.emit({'type': 'response.done', 'response': {'id': 'first', 'status': 'cancelled', 'output': []}})
        await until(lambda: media.clearing is not None or media.failed.is_set())
        assert not media.closed and not voice.failed.is_set(), 'Normal SDK interruption fenced the live media session'
        await media.clearing
        assert peer.connections == 1 and not peer.closed.is_set()
        peer.emit({'type': 'input_audio_buffer.speech_stopped', 'audio_end_ms': 500, 'item_id': 'human-second'})
        peer.response('second', 'second-item')
        before = media.output.total_drained_samples
        for _ in range(10):
            peer.audio('second', 'second-item')
            await asyncio.sleep(.02)
        await until(lambda: media.output.total_drained_samples > before)
        assert not media.closed and not voice.failed.is_set()
    finally:
        release.set()
        assert await voice.aclose()

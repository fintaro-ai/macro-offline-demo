"""Grant and real child-pipe checks; synthetic data, no SFU or provider."""
import asyncio
import base64
import hashlib
import json
import os
from pathlib import Path
from types import SimpleNamespace
from dataclasses import replace

import pytest
from livekit import rtc
from control import Control
from vccli_media import VccliMedia, check_policy, owner_proof, validate_grant

GENERATION = '00000000-0000-4000-8000-000000000001'
IDENTITY = 'vcd-' + hashlib.sha256(b'owner').hexdigest() + '-' + GENERATION
CONTROL = Control(GENERATION, 3, 'running', False, IDENTITY, 'room', 1100, 10, frozenset({'human'}), 100)


def grant():
    claims = {'sub': IDENTITY, 'exp': 1010, 'video': {'room': 'room', 'roomJoin': True,
              'canPublish': True, 'canSubscribe': True, 'canPublishData': False,
              'canPublishSources': ['microphone']}}
    payload = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip('=')
    return {'policyVersion': 1, 'generation': GENERATION, 'controlVersion': 3,
            'roomName': 'room', 'botIdentity': IDENTITY, 'humanIdentities': ['human'],
            'address': 'livekit/macro/room', 'token': 'synthetic.' + payload + '.synthetic'}


def test_foreign_owner_wrong_room_expired_and_stale_grants_fail_closed():
    value = grant()
    assert validate_grant(value, CONTROL, 'owner', now=1000) == value['token']
    for kwargs in ({'owner': 'foreign', 'now': 1000}, {'owner': 'owner', 'now': 1011}):
        with pytest.raises(ValueError):
            validate_grant(value, CONTROL, **kwargs)
    for key, bad in [('roomName', 'other'), ('generation', 'stale'), ('controlVersion', 2),
                     ('humanIdentities', ['bot']), ('address', 'livekit/macro/other')]:
        with pytest.raises(ValueError):
            validate_grant({**value, key: bad}, CONTROL, 'owner', now=1000)
    for state in (replace(CONTROL, muted=True), replace(CONTROL, desired='paused')):
        with pytest.raises(ValueError):
            validate_grant(value, state, 'owner', now=1000)


def test_join_needs_exact_source_generation_and_identity_policy():
    policy = {'version': 1, 'generation': GENERATION, 'controlVersion': 3,
              'identity': IDENTITY, 'humanIdentities': ['human']}
    check_policy({'op': 'joined', 'voicePolicy': policy}, CONTROL)
    for event in ({'op': 'joined'}, {'op': 'joined', 'voicePolicy': {**policy, 'humanIdentities': ['human', 'bot']}},
                  {'op': 'joined', 'voicePolicy': {**policy, 'controlVersion': 2}},
                  {'op': 'joined', 'voicePolicy': {**policy, 'identity': 'another'}}):
        with pytest.raises(RuntimeError):
            check_policy(event, CONTROL)


@pytest.mark.asyncio
async def test_owner_proof_requires_pipe_and_eof(tmp_path):
    file = (tmp_path / 'not-a-pipe').open('wb')
    try:
        with pytest.raises(ValueError):
            await owner_proof(file.fileno())
    finally:
        file.close()
    read, write = os.pipe()
    try:
        os.write(write, b'synthetic-owner-proof\n')
        os.close(write)
        assert await owner_proof(read) == 'synthetic-owner-proof'
    finally:
        os.close(read)


@pytest.mark.asyncio
@pytest.mark.parametrize("ack", [False, True])
async def test_cli_policy_admission_pcm_and_explicit_cleanup(tmp_path, monkeypatch, ack):
    cli = tmp_path / 'vccli'
    # A local executable exercises actual inherited FDs and owned-process cleanup.
    # No fixture token is usable outside this offline test.
    cli.write_text('''#!/usr/bin/env python3
import json,os,sys,signal
cmd=sys.argv[1]
if cmd=='whoami':
    print(json.dumps({'sub':'owner','roles':['vc.user']}))
elif cmd=='join':
    fd=int(sys.argv[sys.argv.index('--livekit-token-fd')+1])
    value=b''
    while True:
        chunk=os.read(fd,4096)
        if not chunk: break
        value+=chunk
    assert value.startswith(b'synthetic.')
    assert all('synthetic.' not in arg for arg in sys.argv)
    assert 'VOICE_NEWAPI_KEY' not in os.environ and 'VCCLI_TOKEN' not in os.environ
    print(json.dumps({'op':'joined','sid':'test', **POLICY}),flush=True)
    signal.pause()
elif cmd=='listen':
    for _ in range(10): os.write(1,bytes(1920))
    signal.pause()
elif cmd=='say':
    while os.read(0,1920): pass
elif cmd=='leave':
    print('{}')
'''.replace('POLICY', repr({'voicePolicy': {'version': 1, 'generation': GENERATION, 'controlVersion': 3, 'identity': IDENTITY, 'humanIdentities': ['human']}}) if ack else '{}'))
    cli.chmod(0o700)
    monkeypatch.setenv('VOICE_NEWAPI_KEY', 'synthetic-private')
    monkeypatch.setenv('VCCLI_TOKEN', 'must-not-forward-fixture-auth')
    monkeypatch.setattr('vccli_media.time.time', lambda: 1000)
    media = VccliMedia(SimpleNamespace(vccli_bin=str(cli)), asyncio.Event())
    if ack:
        await media.start(CONTROL, grant())
        media.input.on_attached()
        frame = await asyncio.wait_for(media.input.__anext__(), 2)
        assert frame.sample_rate == 24000 and frame.num_channels == 1
        for _ in range(3):
            await media.output.capture_frame(rtc.AudioFrame(bytes(960), 24000, 1, 480))
    else:
        with pytest.raises(RuntimeError, match='policy unavailable'):
            await media.start(CONTROL, grant())
    await media.aclose()
    assert media.closed and not media.owns_session
    assert all(p.returncode is not None for p in media.processes)
    assert media.processes[-1].returncode == 0


@pytest.mark.asyncio
async def test_backpressure_is_terminal_and_fence_discards_input():
    media = VccliMedia(None, asyncio.Event())
    blocked = asyncio.Event()
    class Writer:
        def write(self, pcm):
            assert len(pcm) == 1920
        async def drain(self):
            await blocked.wait()
    media.say = SimpleNamespace(stdin=Writer())
    media.frames.put_nowait(rtc.AudioFrame(bytes(960), 24000, 1, 480))
    with pytest.raises(RuntimeError, match='backpressure'):
        await media.write(bytes(1920))
    assert media.closed and media.failed.is_set()
    assert media.frames.get_nowait() is None


@pytest.mark.asyncio
async def test_pcm_conversion_has_one_mono_media_path():
    media = VccliMedia(None, asyncio.Event())
    packets = []
    async def write(pcm): packets.append(pcm)
    media.write = write
    for _ in range(10):
        await media.output.capture_frame(rtc.AudioFrame(bytes(960), 24000, 1, 480))
    assert 8 <= len(packets) <= 10
    assert all(len(pcm) == 1920 for pcm in packets)
    # The native high-quality resampler dithers silence by one PCM unit.
    import array
    assert max(abs(n) for pcm in packets for n in array.array('h', pcm)) <= 1
    # An interrupt cannot claim to clear the current unacknowledged vcd queue.
    media.output.clear_buffer()
    assert media.closed and media.failed.is_set()

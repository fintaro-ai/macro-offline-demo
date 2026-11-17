"""Grant and real child-pipe checks; synthetic data, no SFU or provider."""
import asyncio
import array
import base64
import hashlib
import fcntl
import json
import os
import sys
from pathlib import Path
from types import SimpleNamespace
from dataclasses import replace

import pytest
from livekit import rtc
from control import Control
from vccli_media import VccliMedia, check_policy, check_receipt, owner_proof, validate_grant

@pytest.mark.asyncio
@pytest.mark.parametrize('samples', [2401, 9600, 25017])
async def test_provider_transport_chunks_stream_without_fencing(samples):
    import array
    media = VccliMedia(SimpleNamespace(), asyncio.Event())
    media.ready.set()
    packets = []
    async def write(pcm, epoch=None, *, on_accepted=None, authorized=None):
        if on_accepted is not None:
            on_accepted()
        packets.append(pcm)
    media.write = write
    pcm = array.array('h', (6000 if n % 48 < 24 else -6000 for n in range(samples)))
    await media.output.capture_frame(rtc.AudioFrame(pcm.tobytes(), 24000, 1, samples))
    assert not media.closed and not media.failed.is_set()
    assert max(1, samples // 480 - 2) <= len(packets) <= samples // 480
    assert all(len(packet) == 1920 for packet in packets)
    assert any(any(packet) for packet in packets)
    assert media.output.duration == pytest.approx(len(packets) * .02)


@pytest.mark.asyncio
async def test_provider_transport_chunk_stops_after_epoch_change():
    media = VccliMedia(SimpleNamespace(), asyncio.Event())
    media.ready.set()
    packets = []
    async def write(pcm, epoch=None, *, on_accepted=None, authorized=None):
        if on_accepted is not None:
            on_accepted()
        packets.append(pcm)
        media.discard()
    media.write = write
    await media.output.capture_frame(rtc.AudioFrame(bytes(19200), 24000, 1, 9600))
    assert len(packets) == 1
    assert media.media_epoch == 1 and not media.failed.is_set()
    assert not media.output.pending and media.output.duration == 0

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
            'leaseSeconds': 10, 'expiresInSeconds': 100,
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


def joined():
    # Exact protocol 1.3 CLI JSON shape, including fields absent from the old
    # synthetic fixture. Unknown safe keys survive the CLI's redacted output.
    return {'op': 'joined', 'req': 'r1', 'sid': 's1', 'addr': 'livekit/macro/room',
            'participants': [], 'caps': {'perParticipant': True, 'send': True, 'e2ee': False,
                'macroVoice': 1, 'fencedLeave': 1, 'outputClear': 'native-source-v1'},
            'voicePolicy': {'version': 1, 'generation': GENERATION, 'controlVersion': 3,
                'identity': IDENTITY, 'humanIdentities': ['human']}}


def receipt(op):
    event = {'op': op, 'req': 'r2' if op == 'output-cleared' else 'r1', 'sid': 's1',
             'voiceFence': {'generation': GENERATION, 'identity': IDENTITY}}
    if op == 'output-cleared':
        event.update(scope='native-source', maxWaitMs=100)
    return event


def test_join_needs_capabilities_address_sid_and_all_five_policy_fields():
    event = joined()
    check_policy(event, CONTROL, 'livekit/macro/room', 's1')
    check_policy({**event, 'voicePolicy': {**event['voicePolicy'], 'future': 'safe'}}, CONTROL)
    for key, bad in [('version', 2), ('version', True), ('generation', 'stale'), ('controlVersion', 2),
                     ('identity', 'another'), ('humanIdentities', ['human', 'bot'])]:
        with pytest.raises(RuntimeError):
            check_policy({**event, 'voicePolicy': {**event['voicePolicy'], key: bad}}, CONTROL)
    for key in event['caps']:
        if key not in ('macroVoice', 'fencedLeave', 'outputClear'):
            continue
        for bad in (None, 0, 2, True, 'old'):
            with pytest.raises(RuntimeError):
                check_policy({**event, 'caps': {**event['caps'], key: bad}}, CONTROL)
    for changes in ({'voicePolicy': None}, {'caps': {}}, {'caps': None}, {'req': ''}, {'req': True}, {'sid': True}, {'sid': 'successor'}, {'addr': 'other'}):
        with pytest.raises(RuntimeError):
            check_policy({**event, **changes}, CONTROL, 'livekit/macro/room', 's1')


@pytest.mark.parametrize('op', ['leave-ok', 'output-cleared'])
def test_only_correlated_exact_fence_receipt_counts_as_cleanup(op):
    event = receipt(op)
    check_receipt(event, op, 's1', event['voiceFence'])
    changes = [{'req': ''}, {'req': True}, {'sid': True}, {'sid': 'successor'}, {'voiceFence': {}}, {'op': 'closed'},
               {'op': 'not_found'}, {'error': {'code': 'not_found'}, 'op': None}]
    if op == 'output-cleared':
        changes += [{'scope': 'receiver'}, {'maxWaitMs': 99}]
    for change in changes:
        with pytest.raises(RuntimeError):
            check_receipt({**event, **change}, op, 's1', event['voiceFence'])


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


@pytest.fixture
def cli_fixture(tmp_path, monkeypatch):
    def create(mode='ok', require_anchor=False):
        cli = tmp_path / 'vccli'
        log = tmp_path / 'commands.jsonl'
        # Actual inherited FD and PCM pipes; JSON shapes match the reviewed CLI.
        # The log only holds nonsecret command/fence arguments, never grant data.
        cli.write_text('#!/usr/bin/env python3\n' +
            'MODE=' + repr(mode) + '\nLOG=' + repr(str(log)) + '\n' +
            'REQUIRE_ANCHOR=' + repr(require_anchor) + '\n' +
            'ACK=' + repr(joined()) + '\nCLEAR=' + repr(receipt('output-cleared')) + '\n' +
            'LEAVE=' + repr(receipt('leave-ok')) + '\n' + '''
import hashlib,json,os,sys,signal,time
cmd=sys.argv[1]
with open(LOG,'a') as log: log.write(json.dumps(sys.argv[1:])+'\\n')
if cmd=='join' and REQUIRE_ANCHOR:
    def stopped(*_):
        with open(LOG,'a') as log: log.write(json.dumps(['anchor-stopped'])+'\\n')
        sys.exit(0)
    signal.signal(signal.SIGTERM,stopped)
    if MODE=='spawn-fence': print('spawn-ready',flush=True)
assert all('synthetic.' not in arg for arg in sys.argv)
assert 'VOICE_NEWAPI_KEY' not in os.environ and 'VCCLI_TOKEN' not in os.environ
if cmd != 'whoami':
    assert sys.argv[sys.argv.index('--voice-generation')+1] == ACK['voicePolicy']['generation']
    assert sys.argv[sys.argv.index('--voice-identity')+1] == ACK['voicePolicy']['identity']
if cmd in ('renew','output-clear'):
    assert sys.argv[sys.argv.index('--sid')+1] == 's1'
if cmd=='whoami':
    print(json.dumps({'sub':'owner','roles':['vc.user']}))
elif cmd in ('join','renew'):
    fd=int(sys.argv[sys.argv.index('--livekit-token-fd')+1])
    value=b''
    while True:
        chunk=os.read(fd,4096)
        if not chunk: break
        value+=chunk
    assert value.startswith(b'synthetic.')
    if MODE=='no-policy': ACK.pop('voicePolicy')
    if MODE=='no-caps': ACK.pop('caps')
    if cmd=='renew':
        ACK['req']='r2'
        if MODE=='renew-successor': ACK['sid']='successor'
        if MODE=='renew-timeout': signal.pause()
        if MODE=='renew-eof': sys.exit(0)
        if MODE=='renew-stale-policy': ACK['voicePolicy']['controlVersion']-=1
        if MODE=='renew-bad-req': ACK['req']=''
        if MODE=='renew-missing-caps': ACK['caps']={}
    print(json.dumps(ACK),flush=True)
    if cmd=='renew' and MODE=='renew-nonzero': sys.exit(1)
    if cmd=='renew' and MODE=='renew-trailing': print('{}',flush=True)
    if cmd=='join':
        if MODE=='anchor-eof': sys.exit(0)
        signal.pause()
elif cmd=='listen':
    if MODE=='listen-mismatch': ACK['voicePolicy']['controlVersion']=2
    print(json.dumps(ACK),file=sys.stderr,flush=True)
    if MODE=='listen-eof': sys.exit(0)
    for _ in range(3): os.write(1,bytes(1920))
    signal.pause()
elif cmd=='say':
    # Readiness acknowledgement is test-only stdout, never mixed into raw listen.
    print('ready',flush=True)
    if MODE=='say-no-read': signal.pause()
    tick=time.monotonic()+.02
    while True:
        frame=bytearray()
        while len(frame)<1920:
            chunk=os.read(0,1920-len(frame))
            if not chunk: sys.exit(0)
            frame.extend(chunk)
        if MODE=='say-metered-paced': print(hashlib.sha256(frame).hexdigest(),flush=True)
        if MODE in ('say-paced','say-metered-paced'):
            time.sleep(max(0,tick-time.monotonic()))
            tick+=.02
elif cmd in ('leave','output-clear'):
    if cmd=='leave' and REQUIRE_ANCHOR:
        with open(LOG) as log:
            assert all(json.loads(line)[0]!='anchor-stopped' for line in log)
    event=LEAVE if cmd=='leave' else CLEAR
    if MODE==cmd+'-eof': sys.exit(0)
    if MODE==cmd+'-timeout': signal.pause()
    if MODE==cmd+'-closed': event={'op':'closed','sid':'s1'}
    if MODE==cmd+'-stale': event['voiceFence']['generation']='stale'
    if MODE==cmd+'-successor': event['sid']='successor'
    if MODE==cmd+'-bad-req': event['req']=''
    if MODE==cmd+'-bad-scope': event['scope']='receiver'
    if MODE==cmd+'-bad-wait': event['maxWaitMs']=99
    print(json.dumps(event),flush=True)
''')
        cli.chmod(0o700)
        monkeypatch.setenv('VOICE_NEWAPI_KEY', 'synthetic-private')
        monkeypatch.setenv('VCCLI_TOKEN', 'must-not-forward-fixture-auth')
        monkeypatch.setattr('vccli_media.time.time', lambda: 1000)
        async def resume():
            pass
        async def interrupt_provider():
            return resume
        media = VccliMedia(SimpleNamespace(vccli_bin=str(cli)), asyncio.Event(), interrupt_provider)
        return media, log
    return create


@pytest.mark.asyncio
async def test_cli_policy_admission_pcm_and_explicit_cleanup(cli_fixture):
    media, _ = cli_fixture()
    await media.start(CONTROL, grant())
    await media.say.stdout.readline()
    media.input.on_attached()
    frame = await asyncio.wait_for(media.input.__anext__(), 2)
    assert frame.sample_rate == 24000 and frame.num_channels == 1
    assert frame.samples_per_channel == 480
    for _ in range(3):
        await media.output.capture_frame(rtc.AudioFrame(bytes(960), 24000, 1, 480))
    await media.aclose()
    assert media.closed and not media.owns_session
    assert all(p.returncode is not None for p in media.processes)


@pytest.mark.asyncio
@pytest.mark.parametrize('mode,pre_fenced', [('ok', False), ('ok', True), ('no-policy', False)])
async def test_cleanup_keeps_anchor_until_fenced_leave(cli_fixture, mode, pre_fenced):
    media, log = cli_fixture(mode, require_anchor=True)
    if mode == 'no-policy':
        with pytest.raises(RuntimeError):
            await media.start(CONTROL, grant())
    else:
        await media.start(CONTROL, grant())
    if pre_fenced:
        media.fence()
    original = media.receipt
    async def fenced_receipt(command, op):
        assert media.closed
        await original(command, op)
        assert media.closed
    media.receipt = fenced_receipt
    await media.aclose()
    assert media.closed and not media.owns_session
    assert all(p.returncode is not None for p in media.processes)
    commands = [json.loads(line)[0] for line in log.read_text().splitlines()]
    assert commands.index('leave') < commands.index('anchor-stopped')


@pytest.mark.asyncio
@pytest.mark.parametrize('close_during_spawn', [False, True])
async def test_fence_during_join_spawn_preserves_control_anchor(cli_fixture, monkeypatch, close_during_spawn):
    media, log = cli_fixture('spawn-fence', require_anchor=True)
    original = asyncio.create_subprocess_exec
    created, release, closing = asyncio.Event(), asyncio.Event(), asyncio.Event()
    async def spawn(*args, **kwargs):
        process = await original(*args, **kwargs)
        if args[1] == 'join':
            assert await process.stdout.readline() == b'spawn-ready\n'
            created.set()
            await release.wait()
        return process
    monkeypatch.setattr(asyncio, 'create_subprocess_exec', spawn)
    original_close = media._close
    async def close():
        closing.set()
        await original_close()
    media._close = close
    startup = asyncio.create_task(media.start(CONTROL, grant()))
    await asyncio.wait_for(created.wait(), 2)
    media.fence()
    cleanup = None
    if close_during_spawn:
        cleanup = asyncio.create_task(media.aclose())
        await asyncio.wait_for(closing.wait(), 2)
    release.set()
    with pytest.raises(RuntimeError, match='fenced'):
        await startup
    if cleanup is None:
        cleanup = asyncio.create_task(media.aclose())
    await cleanup
    assert media.anchor is not None and not media.owns_session
    assert media.closed and all(p.returncode is not None for p in media.processes)
    commands = [json.loads(line)[0] for line in log.read_text().splitlines()]
    assert commands.index('join') < commands.index('leave')
    assert 'anchor-stopped' not in commands[:commands.index('leave')]


@pytest.mark.asyncio
async def test_cancelled_close_waits_for_sigkill_and_reaping():
    media = VccliMedia(None, asyncio.Event())
    child = await asyncio.create_subprocess_exec(
        sys.executable, '-c',
        'import signal; signal.signal(signal.SIGTERM,signal.SIG_IGN); print("ready",flush=True); signal.pause()',
        stdout=asyncio.subprocess.PIPE)
    assert await child.stdout.readline() == b'ready\n'
    media.processes.append(child)
    entered = asyncio.Event()
    original = media.reap
    async def reap(process):
        entered.set()
        await original(process)
    media.reap = reap
    closing = asyncio.create_task(media.aclose())
    try:
        await asyncio.wait_for(entered.wait(), 2)
        closing.cancel()
        with pytest.raises(asyncio.CancelledError):
            await closing
        assert child.returncode is not None
        assert media.closing_task.done()
    finally:
        if child.returncode is None:
            child.kill()
        await child.wait()


@pytest.mark.asyncio
@pytest.mark.parametrize('mode', ['no-policy', 'no-caps', 'listen-mismatch'])
async def test_cli_rejects_admission_before_provider_resources(cli_fixture, mode):
    media, _ = cli_fixture(mode)
    with pytest.raises(RuntimeError):
        await media.start(CONTROL, grant())
    await media.aclose()
    assert all(p.returncode is not None for p in media.processes)


@pytest.mark.asyncio
async def test_renew_keeps_anchor_sid_media_streams_and_resampler(cli_fixture):
    media, log = cli_fixture()
    await media.start(CONTROL, grant())
    await media.say.stdout.readline()
    anchor, listen, say = media.processes[1], media.listen, media.say
    old_epoch = media.media_epoch
    media.output.pending.extend(bytes(100))
    resampler = media.output.resampler
    await media.renew(CONTROL, grant())
    assert anchor.returncode is None
    assert listen.returncode is None and say.returncode is None
    assert media.listen is listen and media.say is say
    assert media.media_epoch == old_epoch and media.output.pending == bytes(100)
    assert media.output.resampler is resampler
    await media.aclose()
    commands = [json.loads(line)[0] for line in log.read_text().splitlines()]
    assert commands.count('join') == commands.count('renew') == commands.count('leave') == 1
    assert commands.count('listen') == commands.count('say') == 1


@pytest.mark.asyncio
async def test_same_policy_lease_renewal_preserves_ordered_real_pipe_output(cli_fixture, monkeypatch):
    results = []
    for mode in ('baseline', 'between-chunks', 'blocked-drain'):
        media, _ = cli_fixture('say-metered-paced')
        writing = None
        packets = []
        blocked = asyncio.Event()
        try:
            await media.start(CONTROL, grant())
            await media.say.stdout.readline()
            say, epoch, resampler = media.say, media.media_epoch, media.output.resampler
            original_write, original_drain = say.stdin.write, say.stdin.drain
            def write(pcm):
                packets.append(bytes(pcm))
                original_write(pcm)
            async def drain():
                if say.stdin.transport.get_write_buffer_size() > say.stdin.transport.get_write_buffer_limits()[1]:
                    blocked.set()
                await original_drain()
            say.stdin.write, say.stdin.drain = write, drain
            async def renew():
                # A real extension, not replay of the original grant/deadline.
                monkeypatch.setattr('vccli_media.time.time', lambda: 1001)
                fresh = grant()
                claims = json.loads(base64.urlsafe_b64decode(fresh['token'].split('.')[1] + '=='))
                claims['exp'] = 1011
                fresh['token'] = 'synthetic.' + base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip('=') + '.synthetic'
                await media.renew(CONTROL, fresh)
                assert media.say is say and media.media_epoch == epoch
                assert media.output.resampler is resampler and media.ready.is_set()
            async def feed():
                offset = 0
                for n, samples in enumerate([9600, 9600, 9600, 9600, 9600, 1200]):
                    # Nonperiodic synthetic PCM catches reordered/doubled packets.
                    pcm = array.array('h', (((i + offset) * 7919 % 12001) - 6000 for i in range(samples)))
                    await media.output.capture_frame(rtc.AudioFrame(pcm.tobytes(), 24000, 1, samples))
                    offset += samples
                    if mode == 'between-chunks' and n == 2:
                        await renew()
                media.output.flush()
                await media.output.wait_for_playout()
            writing = asyncio.create_task(feed())
            if mode == 'blocked-drain':
                await asyncio.wait_for(blocked.wait(), 2)
                await renew()
            await asyncio.wait_for(writing, 5)
            # The actual CLI child hashes each consumed packet. Compare every
            # packet, in order, against writes rather than an epoch-after-drain counter.
            async with asyncio.timeout(3):
                for packet in packets:
                    assert (await say.stdout.readline()).strip().decode() == hashlib.sha256(packet).hexdigest()
            assert len(packets) == 103  # Complete 49200-sample turn, including padded tail.
            assert not media.failed.is_set() and not media.closed
            results.append(array.array('h', b''.join(packets)))
        finally:
            if writing and not writing.done():
                writing.cancel()
            if writing:
                await asyncio.gather(writing, return_exceptions=True)
            await media.aclose()
            assert not media.owns_session and all(p.returncode is not None for p in media.processes)
    # Separate native instances dither PCM by one unit. Timing, packet sequence
    # and all samples must otherwise match the uninterrupted native baseline.
    for renewed in results[1:]:
        assert len(renewed) == len(results[0])
        assert max(abs(a - b) for a, b in zip(results[0], renewed)) <= 2


@pytest.mark.asyncio
async def test_output_clear_during_real_pipe_drain_preserves_successor(cli_fixture):
    media, _ = cli_fixture('say-no-read')
    writing = None
    try:
        await media.start(CONTROL, grant())
        old = media.say
        await old.stdout.readline()
        draining = asyncio.Event()
        original_drain = old.stdin.drain
        async def drain():
            if old.stdin.transport.get_write_buffer_size() > old.stdin.transport.get_write_buffer_limits()[1]:
                draining.set()
            await original_drain()
        old.stdin.drain = drain
        old_epoch = media.media_epoch
        # A real nonreading child fills the OS pipe and pauses the StreamWriter.
        # No mocked drain exception: stop_media itself closes the old pipe.
        writing = asyncio.create_task(media.output.capture_frame(
            rtc.AudioFrame(bytes(25017 * 2), 24000, 1, 25017)))
        await asyncio.wait_for(draining.wait(), 2)
        media.output.clear_buffer()
        await media.clearing
        await asyncio.wait_for(writing, 2)
        await media.say.stdout.readline()
        assert media.media_epoch > old_epoch
        assert old.returncode is not None and media.say is not old
        assert not media.closed and not media.failed.is_set()
        assert not media.output.pending and media.output.duration == 0
        await media.write(bytes(1920))
    finally:
        if writing is not None:
            await asyncio.gather(writing, return_exceptions=True)
        await media.aclose()
        assert all(p.returncode is not None for p in media.processes)


@pytest.mark.asyncio
@pytest.mark.parametrize('pipe_bytes', [None, 4096])
async def test_healthy_paced_real_pipe_accepts_provider_burst(cli_fixture, pipe_bytes):
    media, _ = cli_fixture('say-paced')
    try:
        await media.start(CONTROL, grant())
        await media.say.stdout.readline()
        if pipe_bytes is not None:
            fcntl.fcntl(media.say.stdin.transport.get_extra_info('pipe').fileno(),
                        fcntl.F_SETPIPE_SZ, pipe_bytes)
        # Valid 24 kHz transport deltas arrive as a burst. The actual pipe
        # reader consumes exactly 1920 bytes every 20 ms, like vccli say.
        for samples in [9600, 9600, 9600, 9600, 6000]:
            await media.output.capture_frame(rtc.AudioFrame(bytes(samples * 2), 24000, 1, samples))
        assert media.output.duration >= 1.8
        assert not media.closed and not media.failed.is_set()
    finally:
        await media.aclose()
        assert all(p.returncode is not None for p in media.processes)


@pytest.mark.asyncio
async def test_stable_epoch_real_pipe_backpressure_remains_terminal(cli_fixture):
    media, _ = cli_fixture('say-no-read')
    try:
        await media.start(CONTROL, grant())
        await media.say.stdout.readline()
        with pytest.raises(RuntimeError, match='backpressure'):
            await media.output.capture_frame(rtc.AudioFrame(bytes(25017 * 2), 24000, 1, 25017))
        assert media.closed and media.failed.is_set()
    finally:
        await media.aclose()
        assert all(p.returncode is not None for p in media.processes)


@pytest.mark.asyncio
@pytest.mark.parametrize('change', [{'version': 4}, {'humans': frozenset({'other'})}])
async def test_changed_policy_never_sends_a_renew_token(cli_fixture, change):
    media, log = cli_fixture()
    await media.start(CONTROL, grant())
    with pytest.raises(RuntimeError, match='unchanged policy'):
        await media.renew(replace(CONTROL, **change), grant())
    assert media.closed and media.failed.is_set()
    await media.aclose()
    assert 'renew' not in [json.loads(line)[0] for line in log.read_text().splitlines()]


@pytest.mark.asyncio
@pytest.mark.parametrize('mode', ['renew-successor', 'renew-timeout', 'renew-eof',
    'renew-stale-policy', 'renew-bad-req', 'renew-missing-caps', 'renew-nonzero', 'renew-trailing'])
async def test_failed_renew_is_terminal_without_successor_attach(cli_fixture, mode):
    media, log = cli_fixture(mode)
    await media.start(CONTROL, grant())
    with pytest.raises((ValueError, RuntimeError, TimeoutError)):
        await media.renew(CONTROL, grant())
    assert media.closed and media.failed.is_set()
    await media.aclose()
    commands = [json.loads(line)[0] for line in log.read_text().splitlines()]
    assert commands.count('join') == commands.count('listen') == 1


@pytest.mark.asyncio
@pytest.mark.parametrize('change', [{'generation': 'stale'}, {'identity': 'other'},
    {'room': 'other'}, {'desired': 'paused'}, {'muted': True}, {'humans': frozenset()}])
async def test_inactive_or_changed_binding_cannot_renew(cli_fixture, change):
    media, log = cli_fixture()
    await media.start(CONTROL, grant())
    try:
        with pytest.raises((ValueError, RuntimeError)):
            await media.renew(replace(CONTROL, **change), grant())
        assert media.closed and media.failed.is_set()
        assert 'renew' not in [json.loads(line)[0] for line in log.read_text().splitlines()]
    finally:
        await media.aclose()


@pytest.mark.asyncio
async def test_successful_late_renewal_cannot_reopen_terminal_fence(cli_fixture):
    media, _ = cli_fixture()
    await media.start(CONTROL, grant())
    acknowledged, release = asyncio.Event(), asyncio.Event()
    original = media.join_grant
    async def delayed(*args, **kwargs):
        result = await original(*args, **kwargs)
        acknowledged.set()
        await release.wait()
        return result
    media.join_grant = delayed
    renewal = asyncio.create_task(media.renew(CONTROL, grant()))
    try:
        await asyncio.wait_for(acknowledged.wait(), 2)
        media.fence()
        epoch = media.media_epoch
        release.set()
        with pytest.raises(RuntimeError, match='fenced'):
            await renewal
        assert media.closed and media.failed.is_set() and media.media_epoch >= epoch
        with pytest.raises(RuntimeError, match='fenced'):
            await media.write(bytes(1920))
    finally:
        release.set()
        await asyncio.gather(renewal, return_exceptions=True)
        await media.aclose()


@pytest.mark.asyncio
async def test_interrupt_stops_provider_and_writer_before_clear_and_new_say(cli_fixture):
    media, log = cli_fixture()
    await media.start(CONTROL, grant())
    await media.say.stdout.readline()
    old = media.say
    sequence = []
    async def interrupt_provider():
        sequence.append('provider-closed')
        async def resume():
            sequence.append('provider-fresh')
        return resume
    media.interrupt_provider = interrupt_provider
    media.output.pending.extend(bytes(100))
    media.output.clear_buffer()
    assert old in media.expected_exit
    assert not media.ready.is_set() and not media.output.pending
    await media.clearing
    assert sequence == ['provider-closed', 'provider-fresh']
    await media.say.stdout.readline()
    assert old.returncode is not None and media.say is not old
    assert not media.closed and not media.failed.is_set()
    await media.write(bytes(1920))
    await media.aclose()
    commands = [json.loads(line)[0] for line in log.read_text().splitlines()]
    clear = commands.index('output-clear')
    assert commands.index('say') < clear < len(commands) - 1 - commands[::-1].index('say')


@pytest.mark.asyncio
@pytest.mark.parametrize('mode', ['output-clear-eof', 'output-clear-timeout', 'output-clear-closed',
    'output-clear-stale', 'output-clear-successor', 'output-clear-bad-req',
    'output-clear-bad-scope', 'output-clear-bad-wait'])
async def test_unconfirmed_clear_never_starts_a_new_writer(cli_fixture, mode):
    media, log = cli_fixture(mode)
    await media.start(CONTROL, grant())
    await media.say.stdout.readline()
    media.output.clear_buffer()
    with pytest.raises((ValueError, RuntimeError, TimeoutError)):
        await media.clearing
    await asyncio.wait_for(media.failed.wait(), 1)
    await media.aclose()
    assert [json.loads(line)[0] for line in log.read_text().splitlines()].count('say') == 1


@pytest.mark.asyncio
@pytest.mark.parametrize('mode', ['leave-eof', 'leave-timeout', 'leave-closed',
    'leave-stale', 'leave-successor', 'leave-bad-req'])
async def test_leave_without_receipt_retains_uncertain_lease_and_reaps_children(cli_fixture, mode):
    media, _ = cli_fixture(mode)
    await media.start(CONTROL, grant())
    with pytest.raises((ValueError, RuntimeError, TimeoutError)):
        await media.aclose()
    assert media.owns_session and media.closed
    assert all(p.returncode is not None for p in media.processes)


@pytest.mark.asyncio
@pytest.mark.parametrize('mode', ['anchor-eof', 'listen-eof'])
async def test_transport_eof_never_reattaches_successor(cli_fixture, mode):
    media, log = cli_fixture(mode)
    try:
        await media.start(CONTROL, grant())
    except (ValueError, RuntimeError):
        pass
    await asyncio.wait_for(media.failed.wait(), 2)
    await media.aclose()
    assert [json.loads(line)[0] for line in log.read_text().splitlines()].count('join') == 1


@pytest.mark.asyncio
async def test_backpressure_is_terminal_and_fence_discards_input():
    media = VccliMedia(None, asyncio.Event())
    blocked = asyncio.Event()
    class Writer:
        def write(self, pcm):
            assert len(pcm) == 1920
        async def drain(self):
            await blocked.wait()
    media.ready.set()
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
    async def write(pcm, **kwargs):
        kwargs['on_accepted']()
        packets.append(pcm)
    media.write = write
    media.ready.set()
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


@pytest.mark.asyncio
async def test_interrupt_closes_owned_provider_context_before_native_receipt(cli_fixture):
    from worker import Voice
    media, _ = cli_fixture()
    await media.start(CONTROL, grant())
    await media.say.stdout.readline()
    voice = Voice(None, None)
    voice.microphones = media
    sequence = []
    class ProviderSession:
        async def aclose(self):
            sequence.append('provider-transport-closed')
    class Model:
        sessions = [ProviderSession()]
        async def aclose(self):
            sequence.append('model-closed')
    class Session:
        input = SimpleNamespace(set_audio_enabled=lambda _: None)
        output = SimpleNamespace(set_audio_enabled=lambda _: None)
        async def aclose(self):
            assert 'provider-transport-closed' in sequence
            media.input.on_detached()
            media.output.clear_buffer()  # SDK's close callback must not recurse.
            sequence.append('context-closed')
    voice.model, voice.session = Model(), Session()
    async def fresh(epoch):
        assert voice.model is None and voice.session is None
        assert 'native-receipt' in sequence and media.say is not None
        sequence.append('fresh-provider')
    voice.start_provider = fresh
    media.interrupt_provider = voice.interrupt_provider
    original = media.receipt
    async def checked(command, op):
        if command == 'output-clear':
            assert 'model-closed' in sequence and 'context-closed' in sequence
            assert media.say is None
            sequence.append('native-receipt')
        await original(command, op)
    media.receipt = checked
    media.output.clear_buffer()
    await media.clearing
    assert sequence[-1] == 'fresh-provider' and not media.closed
    assert voice.microphones is media and not media.failed.is_set()
    await media.aclose()


@pytest.mark.asyncio
async def test_cancelled_renew_reaps_own_child_and_requires_fenced_leave(cli_fixture):
    media, _ = cli_fixture('renew-timeout')
    await media.start(CONTROL, grant())
    spawned = asyncio.Event()
    original = media.spawn
    async def spawn(*args, **kwargs):
        process = await original(*args, **kwargs)
        if args[0] == 'renew':
            spawned.set()
        return process
    media.spawn = spawn
    renewal = asyncio.create_task(media.renew(CONTROL, grant()))
    await asyncio.wait_for(spawned.wait(), 2)
    renewal.cancel()
    with pytest.raises(asyncio.CancelledError):
        await renewal
    assert media.closed and media.failed.is_set() and media.owns_session
    await media.aclose()
    assert not media.owns_session and all(p.returncode is not None for p in media.processes)


@pytest.mark.asyncio
async def test_full_five_frame_queue_fails_closed_after_100ms():
    media = VccliMedia(None, asyncio.Event())
    stream = asyncio.StreamReader()
    stream.feed_data(bytes(1920 * 10))
    # A real owned Process is hashable; the stand-in only needs the stream.
    class Child:
        stdout = stream
    await asyncio.wait_for(media.receive(Child()), 1)
    assert media.closed and media.failed.is_set()
    assert media.frames.get_nowait() is None

"""Synthetic pinned-SDK turn boundaries and actual CLI pipe drain receipts."""
import asyncio
import array
import hashlib
import fcntl
from types import SimpleNamespace

import pytest
from livekit import rtc

from test_vccli_media import CONTROL, cli_fixture, grant
from vccli_media import VccliMedia


def pcm_frame(samples, offset=0):
    pcm = array.array('h', (((i + offset) * 7919 % 12001) - 6000 for i in range(samples)))
    return rtc.AudioFrame(pcm.tobytes(), 24000, 1, samples)


@pytest.mark.asyncio
@pytest.mark.parametrize('samples', [1, 240, 480, 2401, 49200, 144000])
@pytest.mark.parametrize('chunk', [239, 9600, 144000])
async def test_complete_native_turn_has_every_nominal_sample_and_separate_padding(samples, chunk):
    media = VccliMedia(SimpleNamespace(), asyncio.Event())
    media.ready.set()
    packets, expected, events = [], bytearray(), []
    reference = rtc.AudioResampler(24000, 48000, num_channels=1)
    async def write(pcm, epoch=None, *, on_accepted=None, authorized=None):
        if on_accepted is not None:
            on_accepted()
        packets.append(pcm)
    media.write = write
    media.output.on('playback_finished', events.append)
    for start in range(0, samples, chunk):
        frame = pcm_frame(min(chunk, samples - start), start)
        await media.output.capture_frame(frame)
        for converted in reference.push(frame):
            expected.extend(converted.data.cast('B'))
    for converted in reference.flush():
        expected.extend(converted.data.cast('B'))
    media.output.flush()
    assert not events
    event = await asyncio.wait_for(media.output.wait_for_playout(), 2)
    nominal, padding = samples * 2, (-samples * 2) % 960
    actual = b''.join(packets)
    assert len(expected) == nominal * 2
    assert len(actual) == (nominal + padding) * 2
    assert all(len(packet) == 1920 for packet in packets)
    assert actual[nominal * 2:] == bytes(padding * 2)
    assert max(abs(a - b) for a, b in zip(array.array('h', actual[:nominal * 2]),
                                        array.array('h', expected))) <= 2
    assert event.playback_position == pytest.approx(samples / 24000)
    assert not event.interrupted and events == [event]
    assert media.output.last_payload_samples == media.output.total_payload_samples == nominal
    assert media.output.last_padding_samples == media.output.total_padding_samples == padding
    assert media.output._pending_playback_count == 0
    assert not media.output.pending and media.output.drain_task is None
    assert not media.closed


@pytest.mark.asyncio
async def test_repeated_flush_and_next_turn_share_one_bounded_drain():
    media = VccliMedia(SimpleNamespace(), asyncio.Event())
    media.ready.set()
    entered, release, next_started = asyncio.Event(), asyncio.Event(), asyncio.Event()
    packets, events = [], []
    async def write(pcm, epoch=None, *, on_accepted=None, authorized=None):
        entered.set()
        await release.wait()
        if on_accepted is not None:
            on_accepted()
        packets.append(pcm)
    media.write = write
    media.output.on('playback_finished', events.append)
    await media.output.capture_frame(pcm_frame(240))
    media.output.flush()
    tail = media.output.drain_task
    await entered.wait()
    for _ in range(1000):
        media.output.flush()
    async def next_turn():
        next_started.set()
        await media.output.capture_frame(pcm_frame(480))
        media.output.flush()
        await media.output.wait_for_playout()
    successor = asyncio.create_task(next_turn())
    await next_started.wait()
    assert media.output.drain_task is tail and len(media.tasks) == 1
    assert media.output.captured_playout_segments == 1 and not events
    release.set()
    await asyncio.wait_for(successor, 2)
    assert len(packets) == 2 and len(events) == 2
    assert [ev.playback_position for ev in events] == [.01, .02]
    assert media.output.captured_playout_segments == 2
    assert media.output.total_payload_samples == 1440
    assert media.output.total_padding_samples == 480


@pytest.mark.asyncio
@pytest.mark.parametrize('during', ['before-start', 'draining'])
async def test_cancelled_flush_fences_and_finishes_sdk_segment(during):
    media = VccliMedia(SimpleNamespace(), asyncio.Event())
    media.ready.set()
    entered, release = asyncio.Event(), asyncio.Event()
    async def write(pcm, epoch=None, *, on_accepted=None, authorized=None):
        entered.set()
        await release.wait()
        if on_accepted is not None:
            on_accepted()
    media.write = write
    await media.output.capture_frame(pcm_frame(240))
    media.output.flush()
    tail = media.output.drain_task
    if during == 'draining':
        await entered.wait()
    tail.cancel()
    await asyncio.gather(tail, return_exceptions=True)
    event = await asyncio.wait_for(media.output.wait_for_playout(), 2)
    assert media.closed and media.failed.is_set() and event.interrupted
    assert media.output._pending_playback_count == 0
    assert not media.output.pending


@pytest.mark.asyncio
async def test_capture_cancellation_cannot_report_successful_shorter_turn():
    media = VccliMedia(SimpleNamespace(), asyncio.Event())
    media.ready.set()
    entered, release = asyncio.Event(), asyncio.Event()
    async def write(pcm, epoch=None, *, on_accepted=None, authorized=None):
        entered.set()
        await release.wait()
        if on_accepted is not None:
            on_accepted()
    media.write = write
    capture = asyncio.create_task(media.output.capture_frame(pcm_frame(9600)))
    await entered.wait()
    capture.cancel()
    await asyncio.gather(capture, return_exceptions=True)
    media.output.flush()
    event = await asyncio.wait_for(media.output.wait_for_playout(), 2)
    assert media.closed and media.failed.is_set() and event.interrupted
    assert media.output._pending_playback_count == 0


@pytest.mark.asyncio
async def test_clear_during_flush_drops_late_capture_and_counts_fresh_sdk_segment():
    media = VccliMedia(SimpleNamespace(), asyncio.Event())
    media.ready.set()
    # Model the synchronous epoch discard performed by a successful interrupt;
    # real child replacement/receipt is also exercised in the pipe tests below.
    media.interrupt = media.discard
    entered, release, next_started = asyncio.Event(), asyncio.Event(), asyncio.Event()
    packets, events = [], []
    async def write(pcm, epoch=None, *, on_accepted=None, authorized=None):
        entered.set()
        await release.wait()
        if epoch == media.media_epoch:
            if on_accepted is not None:
                on_accepted()
            packets.append(pcm)
    media.write = write
    media.output.on('playback_finished', events.append)
    await media.output.capture_frame(pcm_frame(240))
    media.output.flush()
    old_tail = media.output.drain_task
    await entered.wait()
    async def late_capture():
        next_started.set()
        await media.output.capture_frame(pcm_frame(9600))
    late = asyncio.create_task(late_capture())
    await next_started.wait()
    media.output.clear_buffer()
    release.set()
    await asyncio.gather(old_tail, late, return_exceptions=True)
    assert not packets and len(events) == 1 and events[0].interrupted
    await media.output.capture_frame(pcm_frame(480))
    media.output.flush()
    event = await asyncio.wait_for(media.output.wait_for_playout(), 2)
    assert not event.interrupted and len(packets) == 1
    assert media.output.captured_playout_segments == 2
    assert media.output._pending_playback_count == 0 and not media.closed


@pytest.mark.asyncio
async def test_real_pipe_partial_and_multiple_turns_with_renewal_during_tail(cli_fixture):
    media, _ = cli_fixture('say-metered-paced')
    events = []
    try:
        await media.start(CONTROL, grant())
        say = media.say
        await say.stdout.readline()
        media.output.on('playback_finished', events.append)
        original_drain = say.stdin.drain
        entered, release = asyncio.Event(), asyncio.Event()
        async def drain():
            entered.set()
            await release.wait()
            await original_drain()
        say.stdin.drain = drain
        await media.output.capture_frame(pcm_frame(240))
        epoch, resampler = media.media_epoch, media.output.resampler
        media.output.flush()
        await entered.wait()
        assert not events
        await media.renew(CONTROL, grant())
        assert media.say is say and media.media_epoch == epoch
        assert media.output.resampler is resampler
        release.set()
        await media.output.wait_for_playout()
        assert (await say.stdout.readline()).strip()
        say.stdin.drain = original_drain
        for samples in (1, 480, 2401, 49200):
            digests = []
            original_write = say.stdin.write
            def write(pcm):
                digests.append(hashlib.sha256(pcm).hexdigest())
                original_write(pcm)
            say.stdin.write = write
            await media.output.capture_frame(pcm_frame(samples))
            media.output.flush()
            await asyncio.wait_for(media.output.wait_for_playout(), 4)
            say.stdin.write = original_write
            async with asyncio.timeout(4):
                for digest in digests:
                    assert (await say.stdout.readline()).strip().decode() == digest
            assert len(digests) == (samples * 2 + 959) // 960
            assert media.output.last_payload_samples == samples * 2
            assert media.output.last_padding_samples == (-samples * 2) % 960
        assert len(events) == 5 and all(not ev.interrupted for ev in events)
    finally:
        await media.aclose()
        assert all(p.returncode is not None for p in media.processes)


@pytest.mark.asyncio
async def test_concurrent_captures_reject_without_queued_provider_deltas():
    media = VccliMedia(SimpleNamespace(), asyncio.Event())
    media.ready.set()
    entered, release = asyncio.Event(), asyncio.Event()
    async def write(pcm, epoch=None, *, on_accepted=None, authorized=None):
        entered.set()
        await release.wait()
        if on_accepted is not None:
            on_accepted()
    media.write = write
    first = asyncio.create_task(media.output.capture_frame(pcm_frame(9600)))
    await entered.wait()
    with pytest.raises(RuntimeError, match='concurrent'):
        await media.output.capture_frame(pcm_frame(9600))
    release.set()
    await first
    assert media.closed and media.failed.is_set()
    assert media.output.captured_playout_segments == 1
    assert media.output.total_input_samples == 9600
    assert media.output.total_discarded_samples == 19200


@pytest.mark.asyncio
async def test_flush_during_capture_finishes_same_segment_once():
    media = VccliMedia(SimpleNamespace(), asyncio.Event())
    media.ready.set()
    entered, release = asyncio.Event(), asyncio.Event()
    packets, events = [], []
    async def write(pcm, epoch=None, *, on_accepted=None, authorized=None):
        entered.set()
        await release.wait()
        if on_accepted is not None:
            on_accepted()
        packets.append(pcm)
    media.write = write
    media.output.on('playback_finished', events.append)
    capture = asyncio.create_task(media.output.capture_frame(pcm_frame(9600)))
    await entered.wait()
    media.output.flush()
    tail = media.output.drain_task
    media.output.flush()
    assert media.output.drain_task is tail and not events
    release.set()
    await capture
    await media.output.wait_for_playout()
    assert len(packets) == 20
    assert len(events) == 1 and not events[0].interrupted
    assert media.output.last_payload_samples == 19200


@pytest.mark.asyncio
async def test_same_epoch_reset_retires_drain_before_admitting_successor():
    media = VccliMedia(SimpleNamespace(), asyncio.Event())
    media.ready.set()
    entered, release = asyncio.Event(), asyncio.Event()
    async def write(pcm, epoch=None, *, on_accepted=None, authorized=None):
        entered.set()
        await release.wait()
        if on_accepted is not None:
            on_accepted()
    media.write = write
    await media.output.capture_frame(pcm_frame(240))
    media.output.flush()
    old_tail = media.output.drain_task
    await entered.wait()
    media.output.reset()
    # Keep the capacity-one slot until the retired task actually completes.
    assert media.output.drain_task is old_tail
    await media.output.capture_frame(pcm_frame(480))
    release.set()
    media.output.flush()
    ev = await asyncio.wait_for(media.output.wait_for_playout(), 2)
    assert not ev.interrupted and not media.closed
    assert media.output.captured_playout_segments == 2
    assert media.output.total_payload_samples == 960
    assert media.output.total_discarded_samples == 480


@pytest.mark.asyncio
async def test_flush_has_total_deadline_while_capture_is_still_draining():
    media = VccliMedia(SimpleNamespace(), asyncio.Event())
    media.ready.set()
    entered, release = asyncio.Event(), asyncio.Event()
    async def write(pcm, epoch=None, *, on_accepted=None, authorized=None):
        entered.set()
        await release.wait()
        if on_accepted is not None:
            on_accepted()
    media.write = write
    capture = asyncio.create_task(media.output.capture_frame(pcm_frame(9600)))
    await entered.wait()
    media.output.flush()
    tail = media.output.drain_task
    await asyncio.wait_for(asyncio.gather(tail, return_exceptions=True), 1)
    release.set()
    await capture
    ev = await media.output.wait_for_playout()
    assert ev.interrupted and media.closed and media.failed.is_set()
    assert media.output.total_payload_samples == 0
    assert media.output.total_discarded_samples == 19200


@pytest.mark.asyncio
async def test_real_pipe_tail_backpressure_is_terminal_within_existing_deadline(cli_fixture):
    media, _ = cli_fixture('say-no-read')
    try:
        await media.start(CONTROL, grant())
        await media.say.stdout.readline()
        fcntl.fcntl(media.say.stdin.transport.get_extra_info('pipe').fileno(), fcntl.F_SETPIPE_SZ, 4096)
        await media.output.capture_frame(pcm_frame(1920))
        media.output.flush()
        ev = await asyncio.wait_for(media.output.wait_for_playout(), 1)
        assert ev.interrupted and media.closed and media.failed.is_set()
        assert media.output.total_payload_samples + media.output.total_discarded_samples == 3840
    finally:
        await media.aclose()
        assert all(p.returncode is not None for p in media.processes)


@pytest.mark.asyncio
async def test_real_pipe_clear_reaps_blocked_tail_before_new_writer(cli_fixture):
    media, _ = cli_fixture('say-no-read')
    old_tail = None
    try:
        await media.start(CONTROL, grant())
        old = media.say
        await old.stdout.readline()
        fcntl.fcntl(old.stdin.transport.get_extra_info('pipe').fileno(), fcntl.F_SETPIPE_SZ, 4096)
        draining = asyncio.Event()
        original_drain = old.stdin.drain
        async def drain():
            if old.stdin.transport.get_write_buffer_size() > old.stdin.transport.get_write_buffer_limits()[1]:
                draining.set()
            await original_drain()
        old.stdin.drain = drain
        await media.output.capture_frame(pcm_frame(1920))
        media.output.flush()
        old_tail = media.output.drain_task
        await asyncio.wait_for(draining.wait(), 1)
        media.output.clear_buffer()
        await media.clearing
        await asyncio.gather(old_tail, return_exceptions=True)
        await media.say.stdout.readline()
        assert old.returncode is not None and media.say is not old
        assert not media.closed and not media.failed.is_set()
        await media.output.capture_frame(pcm_frame(240))
        media.output.flush()
        ev = await media.output.wait_for_playout()
        assert not ev.interrupted
        assert media.output.captured_playout_segments == 2
        assert media.output.last_payload_samples == 480
    finally:
        if old_tail:
            await asyncio.gather(old_tail, return_exceptions=True)
        await media.aclose()
        assert all(p.returncode is not None for p in media.processes)


@pytest.mark.asyncio
async def test_retired_tail_error_cannot_fence_same_epoch_successor():
    media = VccliMedia(SimpleNamespace(), asyncio.Event())
    media.ready.set()
    entered = asyncio.Event()
    async def retired_write(pcm, epoch=None, *, on_accepted=None, authorized=None):
        entered.set()
        try:
            await asyncio.Event().wait()
        except asyncio.CancelledError:
            raise BrokenPipeError('retired synthetic pipe') from None
    media.write = retired_write
    await media.output.capture_frame(pcm_frame(240))
    media.output.flush()
    tail = media.output.drain_task
    await entered.wait()
    media.output.reset()
    await tail
    assert not media.closed and not media.failed.is_set()
    async def write(pcm, epoch=None, *, on_accepted=None, authorized=None):
        if on_accepted is not None:
            on_accepted()
    media.write = write
    await media.output.capture_frame(pcm_frame(240))
    media.output.flush()
    ev = await media.output.wait_for_playout()
    assert not ev.interrupted and not media.closed
    assert media.output.last_payload_samples == 480


@pytest.mark.asyncio
@pytest.mark.parametrize('action', ['clear', 'fail', 'fence'])
async def test_submitted_tail_is_not_discarded_when_drain_is_interrupted(cli_fixture, action):
    media, _ = cli_fixture('say-metered-paced')
    try:
        await media.start(CONTROL, grant())
        say = media.say
        await say.stdout.readline()
        submitted, release = asyncio.Event(), asyncio.Event()
        actual_drain = say.stdin.drain
        async def drain():
            await actual_drain()
            submitted.set()
            await release.wait()
        say.stdin.drain = drain
        await media.output.capture_frame(pcm_frame(240))
        media.output.flush()
        tail = media.output.drain_task
        await submitted.wait()
        # Actual child receipt precedes Clear/Fail/Fence while drain is pending.
        assert (await asyncio.wait_for(say.stdout.readline(), 1)).strip()
        if action == 'clear':
            media.output.clear_buffer()
        else:
            getattr(media, action)()
        release.set()
        if media.clearing:
            await media.clearing
        await asyncio.gather(tail, return_exceptions=True)
        ev = await media.output.wait_for_playout()
        assert ev.interrupted
        assert media.output.total_payload_samples == 480
        assert media.output.total_padding_samples == 480
        assert media.output.total_drained_samples == 0
        assert media.output.total_discarded_samples == 0
        assert media.output.total_unconfirmed_samples == 480
        assert media.output.total_unconfirmed_padding_samples == 480
        assert media.output.total_input_samples * 2 == (
            media.output.total_payload_samples + media.output.total_discarded_samples)
    finally:
        await media.aclose()
        assert all(p.returncode is not None for p in media.processes)


@pytest.mark.asyncio
@pytest.mark.parametrize('accepted', [False, True])
async def test_write_failure_distinguishes_unsubmitted_from_unconfirmed_payload(accepted):
    media = VccliMedia(SimpleNamespace(), asyncio.Event())
    media.ready.set()
    class Writer:
        def write(self, pcm):
            if not accepted:
                raise BrokenPipeError('synthetic closed pipe')
        async def drain(self):
            raise BrokenPipeError('synthetic drain failure')
    media.say = SimpleNamespace(stdin=Writer())
    await media.output.capture_frame(pcm_frame(240))
    media.output.flush()
    tail = media.output.drain_task
    await asyncio.gather(tail, return_exceptions=True)
    ev = await media.output.wait_for_playout()
    assert ev.interrupted and media.closed and media.failed.is_set()
    assert media.output.total_payload_samples == (480 if accepted else 0)
    assert media.output.total_discarded_samples == (0 if accepted else 480)
    assert media.output.total_unconfirmed_samples == (480 if accepted else 0)
    assert media.output.total_drained_samples == 0


@pytest.mark.asyncio
async def test_same_epoch_reset_blocks_actual_late_write_after_ready_wait():
    media = VccliMedia(SimpleNamespace(), asyncio.Event())
    media.ready.set()
    writes = []
    waiting, release = asyncio.Event(), asyncio.Event()
    class Writer:
        def write(self, pcm):
            writes.append(len(pcm))
        async def drain(self):
            pass
    media.say = SimpleNamespace(stdin=Writer())
    await media.output.capture_frame(pcm_frame(240))
    # Pause only write admission after capture, then retire without epoch change.
    class Gate:
        async def wait(self):
            waiting.set()
            await release.wait()
    media.ready = Gate()
    media.output.flush()
    old = media.output.drain_task
    await waiting.wait()
    media.output.reset()
    release.set()
    await asyncio.gather(old, return_exceptions=True)
    assert not writes and media.output.total_payload_samples == 0
    assert media.output.total_discarded_samples == 480
    assert not media.closed


@pytest.mark.asyncio
async def test_actual_retired_drain_error_cannot_fence_same_epoch_successor():
    media = VccliMedia(SimpleNamespace(), asyncio.Event())
    media.ready.set()
    submitted = asyncio.Event()
    class Writer:
        def write(self, pcm):
            pass
        async def drain(self):
            submitted.set()
            try:
                await asyncio.Event().wait()
            except asyncio.CancelledError:
                raise BrokenPipeError('synthetic retired writer') from None
    media.say = SimpleNamespace(stdin=Writer())
    await media.output.capture_frame(pcm_frame(240))
    media.output.flush()
    old = media.output.drain_task
    await submitted.wait()
    media.output.reset()
    await old
    assert not media.closed and not media.failed.is_set()
    assert media.output.total_payload_samples == 480
    assert media.output.total_discarded_samples == 0
    assert media.output.total_unconfirmed_samples == 480
    assert media.output.total_drained_samples == 0

import asyncio
from types import SimpleNamespace

import pytest
from livekit import rtc
import audio


class Mixer:
    def __init__(self, *args, **kwargs):
        self.frames = asyncio.Queue()
        self.reading = asyncio.Event()
        self.closed = False
        self.sources = set()

    def add_stream(self, stream):
        self.sources.add(stream)

    def remove_stream(self, stream):
        self.sources.discard(stream)

    async def __anext__(self):
        self.reading.set()
        return await self.frames.get()

    async def aclose(self):
        self.closed = True


class Stream:
    instances = []

    def __init__(self, *args, **kwargs):
        self.closed = False
        self.instances.append(self)

    def __aiter__(self):
        return self

    async def __anext__(self):
        raise StopAsyncIteration

    async def aclose(self):
        self.closed = True


def microphone(identity, changes, fail=False):
    def subscribed(value):
        changes.append((identity, value))
        if fail and not value:
            raise RuntimeError("private SDK payload")
    publication = SimpleNamespace(
        sid=identity, kind=rtc.TrackKind.KIND_AUDIO,
        source=rtc.TrackSource.SOURCE_MICROPHONE, track=object(), set_subscribed=subscribed,
    )
    return SimpleNamespace(
        identity=identity, kind=rtc.ParticipantKind.PARTICIPANT_KIND_STANDARD,
        track_publications={identity: publication},
    )


def microphones(monkeypatch, participants):
    monkeypatch.setattr(audio.rtc, "AudioMixer", Mixer)
    monkeypatch.setattr(audio.rtc, "AudioStream", Stream)
    room = SimpleNamespace(remote_participants=participants, on=lambda *args: None, off=lambda *args: None)
    return audio.Microphones(room, participants)


@pytest.mark.asyncio
async def test_detach_revokes_inflight_retrieval_and_queued_audio(monkeypatch):
    mic = microphones(monkeypatch, {})
    mic.input.on_attached()
    old = mic.mixer
    read = asyncio.create_task(mic.input.__anext__())
    await old.reading.wait()
    # Queue completion and detach happen in the same event-loop turn.
    old.frames.put_nowait("private old frame")
    mic.input.on_detached()
    with pytest.raises(StopAsyncIteration):
        await read
    mic.input.on_attached()
    mic.mixer.frames.put_nowait("fresh frame")
    assert await mic.input.__anext__() == "fresh frame"
    await mic.aclose()
    assert old.closed
    with pytest.raises(StopAsyncIteration):
        await mic.input.__anext__()


@pytest.mark.asyncio
async def test_connected_human_revocation_discards_mixed_queue_and_retains_authorized_sink(monkeypatch):
    changes = []
    people = {key: microphone(key, changes) for key in ("revoked", "remaining")}
    mic = microphones(monkeypatch, people)
    mic.input.on_attached()
    old = mic.mixer
    old_streams = [source[0] for source in mic.streams.values()]
    read = asyncio.create_task(mic.input.__anext__())
    await old.reading.wait()
    old.frames.put_nowait("mixed revoked audio")
    mic.reconcile({"remaining"})
    assert set(mic.streams) == {"remaining"}
    assert mic.streams["remaining"][0] is old_streams[1]
    assert ("revoked", False) in changes
    mic.mixer.frames.put_nowait("fresh remaining audio")
    assert await read == "fresh remaining audio"
    await mic.aclose()
    assert old.closed
    assert all(stream.closed for stream in old_streams)
    assert ("remaining", False) in changes


@pytest.mark.asyncio
async def test_sync_unsubscribe_failure_does_not_skip_other_closures(monkeypatch):
    changes = []
    people = {"bad": microphone("bad", changes, fail=True), "good": microphone("good", changes)}
    mic = microphones(monkeypatch, people)
    streams = [source[0] for source in mic.streams.values()]
    mic.input.on_attached()
    mic.fence()
    assert ("bad", False) in changes and ("good", False) in changes
    assert mic.input.closed
    with pytest.raises(RuntimeError, match="microphone cleanup incomplete"):
        await mic.aclose()
    assert mic.mixer.closed and all(stream.closed for stream in streams)
    assert list(mic.owned.values()) == [people["bad"].track_publications["bad"]]


@pytest.mark.asyncio
async def test_real_sdk_mixer_buffer_is_discarded_on_detach():
    from array import array
    room = SimpleNamespace(remote_participants={}, on=lambda *args: None, off=lambda *args: None)
    mic = audio.Microphones(room, {})
    mic.input.on_attached()
    queued = asyncio.Event()
    blocked = asyncio.Event()

    async def previous_frames():
        yield rtc.AudioFrame(array("h", [1234] * 480).tobytes(), 24000, 1, 480)
        # The mixer asks again only after putting the previous output in its queue.
        queued.set()
        await blocked.wait()

    mic.mixer.add_stream(previous_frames())
    await queued.wait()
    mic.input.on_detached()
    mic.input.on_attached()

    async def fresh_frames():
        yield rtc.AudioFrame(array("h", [5678] * 480).tobytes(), 24000, 1, 480)

    mic.mixer.add_stream(fresh_frames())
    frame = await mic.input.__anext__()
    assert set(frame.data) == {5678}
    await mic.aclose()


@pytest.mark.asyncio
async def test_detach_replaces_all_decoded_sinks_even_for_authorized_humans(monkeypatch):
    changes = []
    people = {"human": microphone("human", changes)}
    mic = microphones(monkeypatch, people)
    mic.input.on_attached()
    previous = mic.streams["human"][0]
    mic.input.on_detached()
    assert mic.streams["human"][0] is not previous
    mic.input.on_attached()
    mic.mixer.frames.put_nowait("newly decoded frame")
    assert await mic.input.__anext__() == "newly decoded frame"
    await mic.aclose()
    assert previous.closed


@pytest.mark.asyncio
@pytest.mark.parametrize("event", ["unsubscribed", "departed"])
async def test_real_mixer_keeps_remaining_publishing_human_after_rtc_change(monkeypatch, event):
    from array import array

    class Decoded:
        def __init__(self, track, **kwargs):
            self.queue = asyncio.Queue()
            self.reads = asyncio.Queue()
            self.closed = False

        def __aiter__(self):
            return self

        async def __anext__(self):
            self.reads.put_nowait(None)
            frame = await self.queue.get()
            if frame is None:
                raise StopAsyncIteration
            return SimpleNamespace(frame=frame)

        async def aclose(self):
            self.closed = True
            self.queue.put_nowait(None)

    def frame(value):
        return rtc.AudioFrame(array("h", [value] * 480).tobytes(), 24000, 1, 480)

    monkeypatch.setattr(audio.rtc, "AudioStream", Decoded)
    people = {key: microphone(key, []) for key in ("departing", "remaining")}
    room = SimpleNamespace(remote_participants=people, on=lambda *args: None, off=lambda *args: None)
    mic = audio.Microphones(room, people)
    mic.input.on_attached()
    departing, remaining = (mic.streams[key][0] for key in people)
    departing.queue.put_nowait(frame(1000))
    remaining.queue.put_nowait(frame(2000))
    assert set((await mic.input.__anext__()).data) == {3000}
    # Synchronize with the mixer's next pending read before removing its peer.
    await remaining.reads.get()
    await remaining.reads.get()
    iterator = mic.streams["remaining"][1]
    mixer = mic.mixer
    if event == "departed":
        mic.departed(people.pop("departing"))
    else:
        participant = people["departing"]
        publication = participant.track_publications["departing"]
        publication.track = None
        mic.unsubscribed(None, publication, participant)
    assert mic.mixer is mixer
    assert mic.input.attached
    assert mic.streams["remaining"][0] is remaining
    assert mic.streams["remaining"][1] is iterator
    remaining.queue.put_nowait(frame(4000))
    assert set((await mic.input.__anext__()).data) == {4000}
    assert not remaining.closed
    await mic.aclose()
    assert departing.closed and remaining.closed


@pytest.mark.asyncio
async def test_detach_during_retrieval_cleanup_cannot_return_selected_frame(monkeypatch):
    mic = microphones(monkeypatch, {})
    mic.input.on_attached()
    cleaning = asyncio.Event()
    finish_cleanup = asyncio.Event()

    class CleanupBarrier(asyncio.Event):
        async def wait(self):
            try:
                return await super().wait()
            finally:
                cleaning.set()
                await finish_cleanup.wait()

    mic.input.changed = CleanupBarrier()
    mic.mixer.frames.put_nowait("frame selected before revocation")
    read = asyncio.create_task(mic.input.__anext__())
    await cleaning.wait()
    mic.input.on_detached()
    finish_cleanup.set()
    with pytest.raises(StopAsyncIteration):
        await read
    await mic.aclose()


@pytest.mark.asyncio
async def test_authorized_identity_can_reconnect_without_control_change(monkeypatch):
    changes = []
    people = {"human": microphone("human", changes)}
    mic = microphones(monkeypatch, people)
    mic.input.on_attached()
    mic.departed(people.pop("human"))
    assert "human" in mic.humans
    assert not mic.streams
    rejoined = microphone("human", changes)
    people["human"] = rejoined
    publication = rejoined.track_publications["human"]
    mic.published(publication, rejoined)
    mic.subscribed(publication.track, publication, rejoined)
    assert "human" in mic.streams
    mic.mixer.frames.put_nowait("newly decoded reconnect frame")
    assert await mic.input.__anext__() == "newly decoded reconnect frame"
    await mic.aclose()


@pytest.mark.asyncio
async def test_authorization_addition_preserves_existing_pipeline(monkeypatch):
    changes = []
    people = {"existing": microphone("existing", changes)}
    mic = microphones(monkeypatch, people)
    mic.input.on_attached()
    mixer = mic.mixer
    source = mic.streams["existing"]
    people["joining"] = microphone("joining", changes)
    mic.reconcile({"existing", "joining"})
    assert mic.mixer is mixer
    assert mic.streams["existing"] is source
    assert "joining" in mic.streams
    assert mic.input.attached
    await mic.aclose()


@pytest.mark.asyncio
async def test_resubscribe_same_sid_replaces_old_track_and_preserves_other_source(monkeypatch):
    changes = []
    people = {key: microphone(key, changes) for key in ("replaced", "remaining")}
    mic = microphones(monkeypatch, people)
    mic.input.on_attached()
    participant = people["replaced"]
    publication = participant.track_publications["replaced"]
    old_track = publication.track
    old_stream, old_iterator, _ = mic.streams[publication.sid]
    other = mic.streams["remaining"]
    mixer = mic.mixer
    # The original wrapper may already have ended, while its SID remains cached.
    with pytest.raises(StopAsyncIteration):
        await old_iterator.__anext__()
    new_track = object()
    publication.track = new_track
    mic.subscribed(new_track, publication, participant)
    replacement = mic.streams[publication.sid]
    assert replacement[0] is not old_stream
    assert replacement[1] is not old_iterator
    assert mic.tracks[publication.sid] is new_track
    assert mic.streams["remaining"] is other
    assert mic.mixer is mixer and mic.input.attached
    # An identical track event is idempotent; old unsubscription is harmless.
    mic.subscribed(new_track, publication, participant)
    mic.unsubscribed(old_track, publication, participant)
    assert mic.streams[publication.sid] is replacement
    await mic.aclose()
    assert old_stream.closed and replacement[0].closed
    assert not mic.tracks


@pytest.mark.asyncio
async def test_revocation_rebuild_does_not_preserve_sink_for_replaced_track(monkeypatch):
    changes = []
    people = {key: microphone(key, changes) for key in ("revoked", "remaining")}
    mic = microphones(monkeypatch, people)
    old = mic.streams["remaining"][0]
    publication = people["remaining"].track_publications["remaining"]
    publication.track = object()
    # Reconciliation can observe a newer public track before its subscribed
    # callback; revocation must attach that actual track, not retain its old sink.
    mic.reconcile({"remaining"})
    assert mic.streams["remaining"][0] is not old
    assert mic.tracks["remaining"] is publication.track
    assert "revoked" not in mic.streams
    await mic.aclose()
    assert old.closed

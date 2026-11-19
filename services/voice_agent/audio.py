"""SDK mixing of server-authorized microphones; never infer authority from metadata."""
import asyncio
from livekit import rtc
from livekit.agents.voice import io


class MixerInput(io.AudioInput):
    """The SDK input-enabled flag does not gate a custom AudioInput."""
    def __init__(self, microphones):
        super().__init__(label="authorized microphones")
        self.microphones = microphones
        self.attached = False
        self.closed = False
        self.changed = asyncio.Event()

    def invalidate(self):
        self.changed.set()
        self.changed = asyncio.Event()

    def on_attached(self):
        if not self.closed:
            self.attached = True
            self.invalidate()

    def on_detached(self):
        self.attached = False
        self.invalidate()
        self.microphones.discard_buffer()

    def close(self):
        self.closed = True
        self.attached = False
        self.invalidate()

    async def __anext__(self):
        while self.attached and not self.closed and not self.microphones.closed:
            mixer = self.microphones.mixer
            changed = self.changed
            read = asyncio.create_task(mixer.__anext__())
            revoked = asyncio.create_task(changed.wait())
            frame = None
            try:
                await asyncio.wait({read, revoked}, return_when=asyncio.FIRST_COMPLETED)
                if not changed.is_set() and mixer is self.microphones.mixer:
                    frame = read.result()
            finally:
                read.cancel()
                revoked.cancel()
                await asyncio.gather(read, revoked, return_exceptions=True)
            # Cancellation cleanup yields too: revocation must be checked after
            # the last await, before a selected frame can escape to the provider.
            if (frame is not None and self.attached and not self.closed
                    and not self.microphones.closed and not changed.is_set()
                    and mixer is self.microphones.mixer):
                return frame
        raise StopAsyncIteration


def eligible(participant, publication, humans):
    return (
        participant.identity in humans
        and participant.kind == rtc.ParticipantKind.PARTICIPANT_KIND_STANDARD
        and publication.kind == rtc.TrackKind.KIND_AUDIO
        and publication.source == rtc.TrackSource.SOURCE_MICROPHONE
    )


class Microphones:
    def __init__(self, room, humans):
        self.room = room
        self.humans = frozenset(humans)
        self.mixer = self.new_mixer()
        self.input = MixerInput(self)
        self.streams = {}
        self.tracks = {}
        self.owned = {}
        self.closed = False
        self.tasks = set()
        self.failures = []
        room.on("track_published", self.published)
        room.on("track_subscribed", self.subscribed)
        room.on("track_unsubscribed", self.unsubscribed)
        room.on("participant_disconnected", self.departed)
        self.reconcile(humans)

    @staticmethod
    def new_mixer():
        return rtc.AudioMixer(24000, 1, blocksize=480, capacity=5)

    def closing(self, awaitable):
        # Keep completed tasks too, so cleanup cannot silently lose a close error.
        self.tasks.add(asyncio.create_task(awaitable))

    def discard_buffer(self, preserve_authorized=False):
        if self.closed:
            return
        previous = self.mixer
        sources = self.streams
        tracks = self.tracks
        self.mixer = self.new_mixer()
        self.streams = {}
        self.tracks = {}
        self.input.invalidate()
        publications = {
            publication.sid: (publication, participant)
            for participant in self.room.remote_participants.values()
            for publication in participant.track_publications.values()
        }
        for sid, (stream, iterator, _) in sources.items():
            previous.remove_stream(iterator)
            current = publications.get(sid)
            if (preserve_authorized and current
                    and current[0].track is tracks.get(sid)
                    and eligible(current[1], current[0], self.humans)):
                # A mixer removal cancels the old wrapper's pending read. Keep the
                # still-authorized native sink, but never reuse that iterator.
                self.add_decoded(stream, current[0].track, current[0], current[1])
            else:
                self.closing(stream.aclose())
        self.closing(previous.aclose())
        for publication, participant in publications.values():
            if (publication.track
                    and eligible(participant, publication, self.humans)):
                self.subscribed(publication.track, publication, participant)

    def reconcile(self, humans):
        humans = frozenset(humans)
        revoked = bool(self.humans - humans)
        self.humans = humans
        if revoked:
            self.discard_buffer(preserve_authorized=True)
        for participant in self.room.remote_participants.values():
            for publication in participant.track_publications.values():
                self.published(publication, participant)
                if publication.track and eligible(participant, publication, humans):
                    self.subscribed(publication.track, publication, participant)

    def published(self, publication, participant):
        if self.closed:
            return
        allowed = eligible(participant, publication, self.humans)
        publication.set_subscribed(allowed)
        if allowed:
            self.owned[id(publication)] = publication
        else:
            self.owned.pop(id(publication), None)

    def subscribed(self, track, publication, participant):
        if self.closed or not eligible(participant, publication, self.humans):
            publication.set_subscribed(False)
            return
        self.owned[id(publication)] = publication
        if publication.sid in self.streams:
            if self.tracks.get(publication.sid) is track:
                return
            # A fresh subscription can reuse a publication SID while replacing
            # its RemoteAudioTrack. Never keep the old native decoded sink.
            self.drop(publication.sid)
        stream = rtc.AudioStream(track, sample_rate=24000, num_channels=1, capacity=5)
        self.add_decoded(stream, track, publication, participant)

    def add_decoded(self, stream, track, publication, participant):
        async def frames():
            async for event in stream:
                if (self.closed or self.tracks.get(publication.sid) is not track
                        or not eligible(participant, publication, self.humans)):
                    break
                yield event.frame

        iterator = frames()
        self.tracks[publication.sid] = track
        self.streams[publication.sid] = (stream, iterator, participant.identity)
        self.mixer.add_stream(iterator)

    def drop(self, sid):
        self.tracks.pop(sid, None)
        source = self.streams.pop(sid, None)
        if source:
            stream, iterator, _ = source
            self.mixer.remove_stream(iterator)
            self.closing(stream.aclose())

    def unsubscribed(self, track, publication, participant):
        # A late acknowledgement for the old track must not remove a replacement
        # subscribed under the same publication SID.
        if track is not None and self.tracks.get(publication.sid) is not track:
            return
        self.drop(publication.sid)

    def departed(self, participant):
        # RTC presence changes do not revoke the authoritative identity grant.
        # Preserve the other native streams and the SDK's active mixer iterator.
        for sid, (_, _, identity) in list(self.streams.items()):
            if identity == participant.identity:
                self.drop(sid)

    def fence(self):
        if self.closed:
            return
        self.closed = True
        self.input.close()
        # Attempt every subscription even if one SDK publication throws.
        for publication in list(self.owned.values()):
            try:
                publication.set_subscribed(False)
                self.owned.pop(id(publication), None)
            except Exception:
                self.failures.append("unsubscribe")
        for event, callback in (("track_published", self.published), ("track_subscribed", self.subscribed),
                                ("track_unsubscribed", self.unsubscribed), ("participant_disconnected", self.departed)):
            try:
                self.room.off(event, callback)
            except Exception:
                self.failures.append("listener")
        for stream, iterator, _ in self.streams.values():
            try:
                self.mixer.remove_stream(iterator)
            except Exception:
                self.failures.append("stream_detach")
            self.closing(stream.aclose())
        self.streams.clear()
        self.tracks.clear()
        self.closing(self.mixer.aclose())

    async def aclose(self):
        self.fence()
        results = await asyncio.gather(*self.tasks, return_exceptions=True)
        if self.failures or any(isinstance(result, BaseException) for result in results):
            raise RuntimeError("microphone cleanup incomplete")

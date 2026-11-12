"""SDK mixing of server-authorized microphones; never infer authority from metadata."""
import asyncio
from livekit import rtc
from livekit.agents.voice import io


class MixerInput(io.AudioInput):
    def __init__(self, mixer):
        super().__init__(label="authorized microphones")
        self.mixer = mixer

    async def __anext__(self):
        return await self.mixer.__anext__()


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
        self.humans = humans
        self.mixer = rtc.AudioMixer(24000, 1, blocksize=480, capacity=5)
        self.streams = {}
        self.closed = False
        self.tasks = set()
        room.on("track_published", self.published)
        room.on("track_subscribed", self.subscribed)
        room.on("track_unsubscribed", self.unsubscribed)
        room.on("participant_disconnected", self.departed)
        self.reconcile(humans)

    def reconcile(self, humans):
        self.humans = humans
        for participant in self.room.remote_participants.values():
            for publication in participant.track_publications.values():
                self.published(publication, participant)
                if publication.track and eligible(participant, publication, humans):
                    self.subscribed(publication.track, publication, participant)
        for sid, (stream, iterator, identity) in list(self.streams.items()):
            if identity not in humans:
                self.drop(sid)

    def published(self, publication, participant):
        if self.closed:
            return
        publication.set_subscribed(eligible(participant, publication, self.humans))

    def subscribed(self, track, publication, participant):
        # Recheck after the asynchronous subscription handshake and again per frame.
        if self.closed or not eligible(participant, publication, self.humans):
            publication.set_subscribed(False)
            return
        if publication.sid in self.streams:
            return
        stream = rtc.AudioStream(track, sample_rate=24000, num_channels=1, capacity=5)

        async def frames():
            async for event in stream:
                if self.closed or not eligible(participant, publication, self.humans):
                    break
                yield event.frame

        iterator = frames()
        self.streams[publication.sid] = (stream, iterator, participant.identity)
        self.mixer.add_stream(iterator)

    def drop(self, sid):
        source = self.streams.pop(sid, None)
        if source:
            stream, iterator, _ = source
            self.mixer.remove_stream(iterator)
            task = asyncio.create_task(stream.aclose())
            self.tasks.add(task)
            task.add_done_callback(self.tasks.discard)

    def unsubscribed(self, track, publication, participant):
        self.drop(publication.sid)

    def departed(self, participant):
        for sid, (_, _, identity) in list(self.streams.items()):
            if identity == participant.identity:
                self.drop(sid)

    async def aclose(self):
        if self.closed:
            return
        self.closed = True
        # Closing decoded streams alone leaves SFU microphone packets subscribed.
        # This worker owns all subscriptions; resume reconciles fresh publications.
        for participant in self.room.remote_participants.values():
            for publication in participant.track_publications.values():
                publication.set_subscribed(False)
        for event, callback in (("track_published", self.published), ("track_subscribed", self.subscribed),
                                ("track_unsubscribed", self.unsubscribed), ("participant_disconnected", self.departed)):
            self.room.off(event, callback)
        for sid in list(self.streams):
            self.drop(sid)
        await self.mixer.aclose()
        await asyncio.gather(*self.tasks, return_exceptions=True)

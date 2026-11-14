"""Join a LiveKit room as call participants and speak recorded German audio.

    publish.py URL ROOM DATA_DIR UTTERANCES

Participant A plays the first UTTERANCES files of DATA_DIR/de in real time
(lead-in silence, 1.5 s gaps). Participant B publishes room tone only (a
negative control for the live path). Credentials come from LIVEKIT_API_KEY and
LIVEKIT_API_SECRET.
"""

from __future__ import annotations

import asyncio
import sys
import wave
from pathlib import Path

import numpy as np
from livekit import api, rtc

RATE = 48000
FRAME = RATE // 100  # 10 ms


def load(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as w:
        assert w.getframerate() == 16000 and w.getnchannels() == 1
        x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)
    n = int(len(x) * RATE / 16000)
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.int16)


async def connect(url: str, room_name: str, identity: str) -> tuple[rtc.Room, rtc.AudioSource]:
    token = (
        api.AccessToken()
        .with_identity(identity)
        .with_grants(api.VideoGrants(room_join=True, room=room_name))
        .to_jwt()
    )
    room = rtc.Room()
    await room.connect(url, token)
    source = rtc.AudioSource(RATE, 1)
    track = rtc.LocalAudioTrack.create_audio_track("mic", source)
    await room.local_participant.publish_track(
        track, rtc.TrackPublishOptions(source=rtc.TrackSource.SOURCE_MICROPHONE)
    )
    return room, source


async def play(source: rtc.AudioSource, samples: np.ndarray) -> None:
    pad = (-len(samples)) % FRAME
    samples = np.concatenate([samples, np.zeros(pad, dtype=np.int16)])
    for i in range(0, len(samples), FRAME):
        frame = rtc.AudioFrame.create(RATE, 1, FRAME)
        np.frombuffer(frame.data, dtype=np.int16)[:] = samples[i : i + FRAME]
        await source.capture_frame(frame)


async def main() -> None:
    url, room_name, data, count = sys.argv[1], sys.argv[2], Path(sys.argv[3]), int(sys.argv[4])
    alice_room, alice = await connect(url, room_name, "macro|alice@example.test")
    bob_room, bob = await connect(url, room_name, "macro|bob@example.test")
    files = sorted((data / "de").glob("*.wav"))[:count]
    silence = lambda seconds: np.zeros(int(RATE * seconds), dtype=np.int16)  # noqa: E731
    roomtone = load(data / "neg" / "roomtone_30s.wav")

    async def bob_task():
        while True:
            await play(bob, roomtone)

    async def alice_task():
        await play(alice, silence(4))
        for f in files:
            await play(alice, load(f))
            await play(alice, silence(1.5))
        await play(alice, silence(3))

    bob_playing = asyncio.create_task(bob_task())
    await alice_task()
    await alice.wait_for_playout()
    bob_playing.cancel()
    await asyncio.sleep(3)
    await alice_room.disconnect()
    await bob_room.disconnect()


if __name__ == "__main__":
    asyncio.run(main())

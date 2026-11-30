import unittest
from unittest.mock import patch, sentinel

import transcriber


class TranscriberConfigurationTest(unittest.TestCase):
    def test_uses_the_stt_selected_by_stt_provider(self):
        with (
            patch.object(transcriber, "build_stt", return_value=sentinel.stt) as build,
            patch.object(transcriber.Agent, "__init__", return_value=None) as init_agent,
        ):
            transcriber.Transcriber(
                participant_identity="participant-id",
                channel_id="channel-id",
                http_client=sentinel.http_client,
            )

        build.assert_called_once_with()
        init_agent.assert_called_once_with(
            instructions="Transcribe user speech.",
            stt=sentinel.stt,
        )


class UnalignedFinalTimingTest(unittest.TestCase):
    """Batch STT finals carry only a duration; timing comes from the VAD."""

    def make(self):
        with (
            patch.object(transcriber, "build_stt", return_value=sentinel.stt),
            patch.object(transcriber.Agent, "__init__", return_value=None),
        ):
            return transcriber.Transcriber(
                participant_identity="participant-id",
                channel_id="channel-id",
                http_client=sentinel.http_client,
            )

    def test_final_without_words_is_placed_before_end_of_speech(self):
        t = self.make()
        end = transcriber.datetime(2026, 11, 8, 12, 0, 10, tzinfo=transcriber.timezone.utc)
        first_audio = end - transcriber.timedelta(seconds=30)
        t._first_audio_wall = first_audio
        t._last_end_of_speech_wall = end

        alt = type("Alt", (), {"start_time": 0.0, "end_time": 4.0})()
        t._note_unaligned_final(alt)

        self.assertEqual(t._pending_last_wall, end)
        self.assertEqual(t._pending_first_wall, end - transcriber.timedelta(seconds=4))
        # The stream t0 anchors the recording timeline at the first audio frame.
        self.assertEqual(t._stream_t0_wall, first_audio)

    def test_turn_with_two_finals_spans_both(self):
        t = self.make()
        base = transcriber.datetime(2026, 11, 8, 12, 0, 0, tzinfo=transcriber.timezone.utc)
        t._first_audio_wall = base
        for end_offset, length in ((5, 3.0), (9, 2.0)):
            t._last_end_of_speech_wall = base + transcriber.timedelta(seconds=end_offset)
            t._note_unaligned_final(type("A", (), {"start_time": 0.0, "end_time": length})())

        self.assertEqual(t._pending_first_wall, base + transcriber.timedelta(seconds=2))
        self.assertEqual(t._pending_last_wall, base + transcriber.timedelta(seconds=9))


if __name__ == "__main__":
    unittest.main()


class MultiUserPrimarySessionTest(unittest.IsolatedAsyncioTestCase):
    """Participants already in the room when the agent joins connect back to back."""

    async def test_only_one_session_is_primary_when_participants_connect_together(self):
        records: list[bool] = []

        class FakeSession:
            def __init__(self, **_kwargs):
                pass

            async def start(self, *, record, **_kwargs):
                await transcriber.asyncio.sleep(0)  # yield like the real start does
                if record and True in records:
                    raise RuntimeError("Only one `AgentSession` can be the primary at a time.")
                records.append(record)

        ctx = type("Ctx", (), {})()
        ctx.proc = type("Proc", (), {"userdata": {"vad": sentinel.vad}})()
        ctx.room = type("Room", (), {"name": "room"})()
        participants = [type("P", (), {"identity": f"user-{i}"})() for i in range(3)]

        with (
            patch.object(transcriber, "AgentSession", FakeSession),
            patch.object(transcriber, "Transcriber", return_value=sentinel.agent),
        ):
            multi = transcriber.MultiUserTranscriber(ctx, sentinel.http_client)
            for participant in participants:
                multi.on_participant_connected(participant)
            await transcriber.asyncio.gather(*list(multi._tasks), return_exceptions=True)
            await transcriber.asyncio.sleep(0)

        self.assertEqual(sorted(records), [False, False, True])
        self.assertEqual(sorted(multi._sessions), ["user-0", "user-1", "user-2"])

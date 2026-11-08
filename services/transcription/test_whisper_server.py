import unittest
import unittest.mock

from fastapi.testclient import TestClient

import whisper_server


class FakeEngine:
    model_name = "fake-model"

    def __init__(self, segments=None, error=None):
        self.segments = segments if segments is not None else [
            {"id": 0, "start": 0.0, "end": 1.0, "text": "Guten Tag.", "avg_logprob": -0.1,
             "compression_ratio": 1.1, "no_speech_prob": 0.01, "temperature": 0.0}
        ]
        self.error = error
        self.calls = []

    async def transcribe(self, audio, language, prompt, temperature):
        self.calls.append((len(audio), language, prompt, temperature))
        if self.error:
            raise self.error
        return {"language": "de", "language_probability": 0.99, "duration": 1.0,
                "duration_after_vad": 0.8, "segments": self.segments}


def post(client, **form):
    return client.post(
        "/v1/audio/transcriptions",
        files={"file": ("a.wav", b"RIFFxxxx", "audio/wav")},
        data=form,
        headers=form.pop("headers", None) or {},
    )


class ServerTest(unittest.TestCase):
    def test_verbose_json_carries_scores(self):
        engine = FakeEngine()
        client = TestClient(whisper_server.create_app(engine))
        body = post(client, response_format="verbose_json", language="de").json()
        self.assertEqual(body["text"], "Guten Tag.")
        self.assertEqual(body["segments"][0]["no_speech_prob"], 0.01)
        self.assertEqual(engine.calls[0][1], "de")

    def test_json_and_text_formats(self):
        client = TestClient(whisper_server.create_app(FakeEngine()))
        self.assertEqual(post(client, response_format="json").json(), {"text": "Guten Tag."})
        self.assertEqual(post(client, response_format="text").text, "Guten Tag.")

    def test_auto_language_is_detection(self):
        engine = FakeEngine()
        post(TestClient(whisper_server.create_app(engine)), language="auto")
        self.assertIsNone(engine.calls[0][1])

    def test_regional_language_code_is_reduced(self):
        engine = FakeEngine()
        post(TestClient(whisper_server.create_app(engine)), language="de-AT")
        self.assertEqual(engine.calls[0][1], "de")

    def test_unknown_format_is_rejected(self):
        client = TestClient(whisper_server.create_app(FakeEngine()))
        self.assertEqual(post(client, response_format="srt").status_code, 400)

    def test_decode_failure_is_422_without_leaking_details(self):
        client = TestClient(whisper_server.create_app(FakeEngine(error=ValueError("secret path"))))
        response = post(client)
        self.assertEqual(response.status_code, 422)
        self.assertNotIn("secret path", response.text)

    def test_api_key_is_enforced_only_when_configured(self):
        open_client = TestClient(whisper_server.create_app(FakeEngine()))
        self.assertEqual(post(open_client).status_code, 200)

        locked = TestClient(whisper_server.create_app(FakeEngine(), api_key="k"))
        self.assertEqual(post(locked).status_code, 401)
        ok = locked.post(
            "/v1/audio/transcriptions",
            files={"file": ("a.wav", b"RIFFxxxx", "audio/wav")},
            headers={"Authorization": "Bearer k"},
        )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(locked.get("/health").status_code, 200)

    def test_empty_upload_is_400(self):
        client = TestClient(whisper_server.create_app(FakeEngine()))
        response = client.post(
            "/v1/audio/transcriptions", files={"file": ("a.wav", b"", "audio/wav")}
        )
        self.assertEqual(response.status_code, 400)


class DecodeSettingsTest(unittest.TestCase):
    def test_defaults_guard_against_hallucination(self):
        kwargs = whisper_server.DecodeSettings().transcribe_kwargs()
        self.assertFalse(kwargs["condition_on_previous_text"])
        self.assertTrue(kwargs["vad_filter"])
        self.assertEqual(kwargs["no_speech_threshold"], 0.6)
        self.assertEqual(kwargs["compression_ratio_threshold"], 2.4)
        self.assertLessEqual(max(kwargs["temperature"]), 0.4)

    def test_env_overrides(self):
        with unittest.mock.patch.dict(
            "os.environ", {"WHISPER_NO_SPEECH_THRESHOLD": "0.5", "WHISPER_VAD_FILTER": "0"}
        ):
            settings = whisper_server.DecodeSettings.from_env()
        self.assertEqual(settings.no_speech_threshold, 0.5)
        self.assertFalse(settings.vad_filter)


if __name__ == "__main__":
    unittest.main()
